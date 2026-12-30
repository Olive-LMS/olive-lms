import { Icon } from '@/components/olive/icon'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-muted px-5 py-10">
      <div className="w-full max-w-[400px] rounded-lg bg-card px-7 py-8 shadow-card-lg">
        <div className="mb-6 flex items-center gap-2 text-primary-strong">
          <Icon name="leaf" size={26} aria-hidden />
          <span className="text-lg font-extrabold tracking-tight">Olive</span>
        </div>
        {children}
      </div>
    </main>
  )
}
