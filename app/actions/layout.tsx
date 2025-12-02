import Link from "next/link"
import { Home, BarChart3, Database, TrendingUp } from 'lucide-react'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-black">
      {/* 상단 네비게이션 */}
      <nav className="bg-gray-900 border-b border-gray-800">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-8">
              <Link href="/admin" className="text-white font-bold text-xl flex items-center gap-2">
                <Home className="h-5 w-5" />
                관리자
              </Link>
              <div className="flex gap-1">
                <Link
                  href="/admin/performance"
                  className="px-4 py-2 text-gray-300 hover:text-white hover:bg-gray-800 rounded transition-colors flex items-center gap-2"
                >
                  <BarChart3 className="h-4 w-4" />
                  성능
                </Link>
                <Link
                  href="/admin/cache-stats"
                  className="px-4 py-2 text-gray-300 hover:text-white hover:bg-gray-800 rounded transition-colors flex items-center gap-2"
                >
                  <Database className="h-4 w-4" />
                  캐시
                </Link>
                <Link
                  href="/admin/ai-scores"
                  className="px-4 py-2 text-gray-300 hover:text-white hover:bg-gray-800 rounded transition-colors flex items-center gap-2"
                >
                  <TrendingUp className="h-4 w-4" />
                  AI 점수
                </Link>
              </div>
            </div>
            <Link href="/" className="text-gray-400 hover:text-white transition-colors text-sm">
              메인으로 돌아가기
            </Link>
          </div>
        </div>
      </nav>

      {/* 페이지 컨텐츠 */}
      {children}
    </div>
  )
}
