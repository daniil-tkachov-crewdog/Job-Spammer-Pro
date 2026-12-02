// Startup loading screen: app title in the centre with an animated loading bar below.
export default function LoadingScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 bg-bg">
      <h1 className="bg-gradient-to-r from-accent to-fuchsia-400 bg-clip-text text-4xl font-bold tracking-tight text-transparent">
        Job Spammer Pro
      </h1>
      <div className="h-1.5 w-64 overflow-hidden rounded-full bg-surface-2">
        <div className="loading-bar h-full rounded-full bg-gradient-to-r from-accent to-fuchsia-400" />
      </div>
    </div>
  )
}
