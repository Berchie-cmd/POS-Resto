export default function OrdersLoadState({ loading, error, onRetry }) {
  return (
    <main className="grid min-h-[calc(100vh-4rem)] place-items-center px-5 py-16">
      <section className="flex max-w-md flex-col items-center gap-4 text-center">
        {loading ? (
          <p role="status" className="text-sm font-semibold">Loading orders...</p>
        ) : (
          <>
            <p role="alert" className="text-sm font-semibold">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-10 rounded bg-[#005230] px-4 text-sm font-semibold text-white dark:bg-[#8AD7A7] dark:text-[#003920]"
            >
              Retry
            </button>
          </>
        )}
      </section>
    </main>
  );
}
