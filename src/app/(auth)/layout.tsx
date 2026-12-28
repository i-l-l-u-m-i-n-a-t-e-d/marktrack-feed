import { Wordmark } from "@/components/workshop/Wordmark";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[56rem] flex-col px-5 sm:px-8">
      <header className="flex h-20 items-center"><Wordmark /></header>
      <main id="content" tabIndex={-1} className="flex-1 pt-6 pb-16 outline-none sm:pt-14">{children}</main>
    </div>
  );
}
