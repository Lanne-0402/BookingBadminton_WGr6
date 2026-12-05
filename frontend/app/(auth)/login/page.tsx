// TODO (TV1): Xây dựng Form Đăng nhập (React Hook Form + Zod -> POST /api/auth/login)
export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Đăng nhập</h1>
        <p className="mt-2 text-sm text-slate-500">
          Trang đăng nhập JWT (Email + Password) — Phụ trách: <strong>TV1</strong>.
        </p>
      </div>
    </div>
  );
}
