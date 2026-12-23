// Charge max disponible par exercice, d'après le profil et le matériel du catalogue.
import { supabase } from '../supabase'
import { maxLoadFor, profileAt, trainingLocations } from './equipment'

// `sessionLocation` est le lieu de la séance ; sans lieu (séance créée à la main), on ne
// limite que si l'utilisateur s'entraîne uniquement chez lui.
// Renvoie { nom d'exercice: kg }. En cas d'échec, aucune limite : la séance reste utilisable.
export async function fetchMaxLoads(userId, exerciseNames, sessionLocation) {
  if (exerciseNames.length === 0) return {}
  const { data: profile } = await supabase
    .from('profiles')
    .select('training_locations, equipment_access, equipment_max_load')
    .eq('id', userId)
    .single()
  const places = trainingLocations(profile)
  const location = sessionLocation || (places.length === 1 ? places[0] : null)
  if (location !== 'HOME') return {}
  const localProfile = profileAt(profile, location)

  const { data: catalog } = await supabase.from('exercises').select('name, equipment').in('name', exerciseNames)

  const limits = {}
  for (const name of exerciseNames) {
    // Exercice hors catalogue : le matériel est déduit du nom seul.
    const matches = (catalog || []).filter((ex) => ex.name === name)
    const loads = (matches.length > 0 ? matches : [{ name }]).map((ex) => maxLoadFor(ex, localProfile)).filter((kg) => kg !== null)
    if (loads.length > 0) limits[name] = Math.max(...loads)
  }
  return limits
}
