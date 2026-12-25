"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto w-full max-w-[68ch] px-4 py-16">
      <h1>This page could not be loaded</h1>
      <p className="mt-4">
        Nothing you saved earlier was changed. Load the page again. If it keeps happening, check the server log on the
        computer that runs EvenBand.
      </p>
      <button className="btn btn-main mt-6" onClick={reset}>Load the page again</button>
    </main>
  );
}
