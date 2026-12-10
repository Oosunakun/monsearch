export type Region = 'jp' | 'non_jp' | 'unknown'
export type RegionState = Region | 'pending'
export type RegionResolver = () => Promise<Region>

export function parseRegionResponse(value: unknown): Region {
  if (value === null || typeof value !== 'object' || !('region' in value) || Object.keys(value).length !== 1) {
    return 'unknown'
  }
  const { region } = value
  return region === 'jp' || region === 'non_jp' ? region : 'unknown'
}
