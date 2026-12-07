// Serves /downloads: the GHCR download totals for both images; every other path is a static asset.
// ponytail: GHCR has no download API, so this reads "Total downloads" off the package page; breaks if GitHub changes that markup.
const pkgs = { ainulindale: 'Ainulindale/pkgs/container/ainulindale', wrapped: 'navidrome-wrapped/pkgs/container/navidrome-wrapped' }

export default {
  async fetch() {
    const out = {}
    await Promise.all(Object.entries(pkgs).map(async ([k, p]) => {
      const r = await fetch(`https://github.com/Quinta0/${p}`, { headers: { 'User-Agent': 'portfolio-download-counter' }, cf: { cacheTtl: 86400, cacheEverything: true } })
      out[k] = Number((await r.text()).match(/Total downloads<\/span>\s*<h3 title="(\d+)"/)?.[1]) || null
    }))
    return Response.json(out, { headers: { 'Cache-Control': 'public, max-age=86400' } })
  },
}
