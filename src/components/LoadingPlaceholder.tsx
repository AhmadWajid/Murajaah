type View = 'reader' | 'review' | 'dashboard' | 'progress'

export default function LoadingPlaceholder({ view }: { view: View }) {
  const reading = view === 'reader' || view === 'review'
  return <div role="status" aria-label={reading ? 'Loading passage' : 'Loading '+view}
    className="loading-placeholder mx-auto w-full">
    {reading ? <div className="max-w-[840px] mx-auto px-6 py-8" aria-hidden="true">
      <div className="h-6 w-32 mx-auto bg-muted rounded-lg mb-10"/>
      {[92,100,84,98,72,96,87,100,65].map((width,i) =>
        <div key={i} style={{width:width+'%'}} className="ml-auto h-4 bg-muted rounded-full mb-9"/>)}
    </div> : view === 'dashboard' ? <div className="space-y-3" aria-hidden="true">
      <div className="w-36 h-7 rounded-md bg-muted"/>
      <div className="bg-card border rounded-2xl divide-y">
        {[1,2,3].map(i => <div key={i} className="flex gap-4 items-center h-20 px-5">
          <div className="size-10 rounded-full bg-muted"/>
          <div className="space-y-2"><div className="rounded w-24 h-4 bg-muted"/><div className="rounded w-16 h-3 bg-muted"/></div>
        </div>)}
      </div>
    </div> : <div className="grid grid-cols-2 md:grid-cols-4 gap-4" aria-hidden="true">
      {[1,2,3,4].map(n => <div key={n} className="h-24 border bg-card rounded-xl"/>)}
    </div>}
  </div>
}
