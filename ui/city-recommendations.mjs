import {resolveBuildingAsset} from './project-info.mjs?v=info2'

export function renderBuildRecommendations(host, {cityId, city, recommendations, options, add, resolveUnit, start}) {
  host.replaceChildren()
  host.hidden = true
  if (city.build || city.production || city.autoProduction || city.queue?.length || !Array.isArray(recommendations)) return

  const shown = new Set()
  for (const project of recommendations) {
    if (!project?.id || shown.has(project.id)) continue
    const action = options.find(a => a.type === 'PRODUCE' && a.city === cityId && a.item === project.id)
    if (!action) continue
    if (!shown.size) add(host, 'strong', 'Stadtberater')
    shown.add(project.id)
    const eta = project.eta_rounds
    const duration = eta == null ? 'Dauer offen' : eta === 1 ? '1 Runde' : eta + ' Runden'
    const button = add(host, 'button', undefined, 'city-recommendation')
    button.type = 'button'
    button.dataset.action = ''
    button.dataset.admin = '1'
    button.title = project.label + ' starten · ' + duration + ' · ' + project.reason
    button.setAttribute('aria-label', button.title)
    const asset = project.kind === 'unit' ? resolveUnit(project.id, city.c) : resolveBuildingAsset(project.id)
    const image = add(button, 'img')
    image.alt = ''
    image.onerror = () => {
      image.onerror = null
      if (asset.fallback) image.src = asset.fallback
    }
    image.src = asset.sprite || asset.path
    add(button, 'strong', project.label)
    add(button, 'span', duration)
    add(button, 'small', project.reason)
    button.onclick = () => start(action)
    if (shown.size === 2) break
  }
  host.hidden = !shown.size
}
