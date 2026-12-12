'use client'

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Structure } from '@/lib/cubes'

/**
 * 구조물을 자동으로 돌려 보여 준다(방송처럼 손으로는 돌릴 수 없다).
 * 한 바퀴 도는 동안 카메라가 옆(8°)과 위(70°) 사이를 천천히 오르내려
 * 옆면으로 높이를, 위에서 기둥 사이 구덩이 바닥까지 볼 수 있다.
 */

const TURN_SECONDS = 14
const TILT_SECONDS = 19
const ELEVATION_MIN = 8
const ELEVATION_MAX = 70

const CUBE_COLOR = '#f1ece0'
const EDGE_COLOR = '#2b3a2c'
/** 정답 공개 때 층마다 칠하는 색(아래층부터) */
const LAYER_COLORS = ['#a5d6a7', '#81c784', '#fde68a', '#fdba74', '#f9a8d4', '#c4b5fd']

export function CubeViewer({ structure, revealed }: { structure: Structure; revealed: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null)
  /** 애니메이션 루프가 읽어 큐브 색을 바꾼다 */
  const revealedRef = useRef(revealed)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    host.appendChild(renderer.domElement)
    // 캔버스가 레이아웃 크기에 끼어들지 않도록 띄워 둔다(휴대폰에서 페이지가 가로로 넘치는 것 방지)
    Object.assign(renderer.domElement.style, { position: 'absolute', inset: '0', display: 'block' })

    const scene = new THREE.Scene()
    scene.add(new THREE.AmbientLight('#ffffff', 1.6))
    // 빛은 카메라를 따라다니지 않으므로 구조물이 돌 때 면마다 밝기가 바뀌어 입체감이 산다
    const sun = new THREE.DirectionalLight('#ffffff', 1.8)
    sun.position.set(4, 10, 6)
    scene.add(sun)

    const { size, heights } = structure
    const top = Math.max(1, ...heights.flat())
    const group = new THREE.Group()
    scene.add(group)

    const box = new THREE.BoxGeometry(1, 1, 1)
    const edges = new THREE.EdgesGeometry(box)
    // 테두리 선이 면과 겹쳐 깜빡이지 않도록 면을 살짝 뒤로 민다
    const faceOpts = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }
    const plain = new THREE.MeshLambertMaterial({ color: CUBE_COLOR, ...faceOpts })
    const layers = LAYER_COLORS.map((color) => new THREE.MeshLambertMaterial({ color, ...faceOpts }))
    const lineMat = new THREE.LineBasicMaterial({ color: EDGE_COLOR })

    const half = (size - 1) / 2
    const meshes: { mesh: THREE.Mesh; level: number }[] = []
    heights.forEach((row, z) =>
      row.forEach((h, x) => {
        for (let level = 0; level < h; level++) {
          const mesh = new THREE.Mesh(box, plain)
          mesh.position.set(x - half, level + 0.5, z - half)
          mesh.add(new THREE.LineSegments(edges, lineMat))
          group.add(mesh)
          meshes.push({ mesh, level })
        }
      }),
    )
    let painted = false
    const paint = (reveal: boolean) => {
      for (const { mesh, level } of meshes) mesh.material = reveal ? layers[level % layers.length] : plain
      painted = reveal
    }

    // 바닥판: 구조물이 놓인 자리를 알려 준다
    const floorGeo = new THREE.PlaneGeometry(size + 0.6, size + 0.6)
    const floorMat = new THREE.MeshLambertMaterial({ color: '#d7e7d8' })
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.01
    group.add(floor)

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200)
    const target = new THREE.Vector3(0, top / 2, 0)
    // 구조물을 감싸는 구가 화면에 다 들어오는 거리
    const radius = Math.sqrt(2 * (size / 2 + 0.3) ** 2 + (top / 2) ** 2)

    let width = 0
    let height = 0
    let distance = 10
    const resize = () => {
      width = host.clientWidth
      height = host.clientHeight
      if (!width || !height) return
      renderer.setSize(width, height, false)
      renderer.domElement.style.width = `${width}px`
      renderer.domElement.style.height = `${height}px`
      camera.aspect = width / height
      const vFov = THREE.MathUtils.degToRad(camera.fov) / 2
      const hFov = Math.atan(Math.tan(vFov) * camera.aspect)
      distance = (radius * 1.12) / Math.sin(Math.min(vFov, hFov))
      camera.updateProjectionMatrix()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)

    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      if (painted !== revealedRef.current) paint(revealedRef.current)
      const t = (now - start) / 1000
      group.rotation.y = (t / TURN_SECONDS) * Math.PI * 2
      // 거의 옆에서 시작해 천천히 위로 올라갔다 내려온다
      const wave = (1 - Math.cos((t / TILT_SECONDS) * Math.PI * 2)) / 2
      const elevation = THREE.MathUtils.degToRad(ELEVATION_MIN + (ELEVATION_MAX - ELEVATION_MIN) * wave)
      camera.position.set(0, target.y + distance * Math.sin(elevation), distance * Math.cos(elevation))
      camera.lookAt(target)
      if (width && height) renderer.render(scene, camera)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      box.dispose()
      edges.dispose()
      plain.dispose()
      layers.forEach((m) => m.dispose())
      lineMat.dispose()
      floorGeo.dispose()
      floorMat.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [structure])

  useEffect(() => {
    revealedRef.current = revealed
  }, [revealed])

  return <div ref={hostRef} className="relative h-full w-full overflow-hidden" aria-label="회전하는 큐브 구조물" role="img" />
}
