"use client"
import { useEffect, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

/** Original visual layout. Activity bar only; no invented numeric completion rate. */
export function PremiumLoading({ message = "페이지 로딩 중…", children }: {message?: string; children?: ReactNode}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  const view = (
    <div role="status" aria-live="polite" aria-busy="true" className="cz-fullscreen-loading fixed inset-0 z-[2147483647] bg-black flex items-center justify-center overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-black to-gray-900" />
      <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-2xl px-8">
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-6xl font-light text-white tracking-[0.2em] mb-4">COMPUTERZONE</h1>
          <p className="text-sm md:text-base text-gray-400 tracking-[0.1em] font-light">CUSTOM PC CONFIGURATOR</p>
        </div>
        <div className="w-full max-w-md">
          <div className="relative mb-8" aria-hidden="true">
            <div className="w-full h-[2px] bg-gray-800 rounded-full overflow-hidden">
              <div className="cz-loader-fill h-full bg-gradient-to-r from-blue-500 to-white rounded-full"><div className="cz-loader-shimmer" /></div>
            </div>
          </div>
          <div className="text-right text-sm text-gray-500 tracking-wider">LOADING</div>
        </div>
        <p className="mt-12 text-center text-gray-400 text-sm tracking-wider">{message}</p>
        {children}
      </div>
      <div className="absolute top-8 left-8 w-12 h-12 border-l-2 border-t-2 border-gray-700" />
      <div className="absolute top-8 right-8 w-12 h-12 border-r-2 border-t-2 border-gray-700" />
      <div className="absolute bottom-8 left-8 w-12 h-12 border-l-2 border-b-2 border-gray-700" />
      <div className="absolute bottom-8 right-8 w-12 h-12 border-r-2 border-b-2 border-gray-700" />
    </div>
  )
  return mounted ? createPortal(view, document.body) : view
}
