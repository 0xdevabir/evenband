import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-[68ch] px-4 py-16">
      <h1>This page does not exist</h1>
      <p className="mt-4">The address may be wrong, or the record was deleted.</p>
      <p className="mt-6">
        <Link href="/companies" className="btn btn-main">Go to your companies</Link>
      </p>
    </main>
  );
}
