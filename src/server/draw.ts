/**
 * Tirage Secret Santa : produit un dérangement de la liste des participants.
 * Chaque participant offre à exactement une personne, chaque personne reçoit
 * exactement une fois, et personne ne tombe sur soi-même.
 *
 * Méthode : mélanges de Fisher-Yates répétés jusqu'à obtenir une permutation
 * sans point fixe. Pour n >= 3, la probabilité de succès à chaque essai est
 * d'environ 37 %, donc quelques essais suffisent. Un repli déterministe
 * (rotation d'un cran après mélange) garantit la terminaison.
 */
export function drawAssignments(
  participantIds: string[],
  random: () => number = Math.random,
): Map<string, string> {
  if (participantIds.length < 3) {
    throw new Error('Il faut au moins 3 participants pour tirer au sort.');
  }
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error('Participants en double dans le tirage.');
  }

  const shuffled = [...participantIds];
  for (let attempt = 0; attempt < 200; attempt += 1) {
    shuffleInPlace(shuffled, random);
    if (shuffled.every((receiverId, index) => receiverId !== participantIds[index])) {
      return new Map(participantIds.map((giverId, index) => [giverId, shuffled[index]]));
    }
  }

  // Repli : on mélange une dernière fois puis on décale d'un cran.
  // Le décalage garantit qu'aucun participant ne reçoit de lui-même.
  shuffleInPlace(shuffled, random);
  return new Map(
    shuffled.map((giverId, index) => [giverId, shuffled[(index + 1) % shuffled.length]]),
  );
}

function shuffleInPlace(values: string[], random: () => number): void {
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
}
