/** One tap: Jarvis looks at the real data of the active world and names one next step. */
export const WAT_NU_PROMPT =
  'Wat nu? Kijk naar mijn echte taken, afspraken van vandaag en mijn weekkeuze, en zeg me wat ik nu het best als éérste doe. Eén concrete stap, met in één zin waarom. Als er niets dringend is, zeg dat gerust: dan mag ik ook rusten of iets uit mijn weekkeuze oppakken.';

export function watNuPromptWithEnergy(energyLabel?: string): string {
  return energyLabel ? `${WAT_NU_PROMPT} Mijn energie vandaag: ${energyLabel}.` : WAT_NU_PROMPT;
}
