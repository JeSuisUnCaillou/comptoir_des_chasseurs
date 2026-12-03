# Harness — seconde passe du 2026-12-03 (fausse alerte)

Issue #381, ouverte le 2026-12-03 à 10:52 UTC par le fil des nettoyages de
la revue (#375), qui comptait « 26 PR mergées depuis la dernière passe ».
Le propriétaire a accepté la passe sur une carte de décision à 11:19.
Précédent : [2026-12-03-harness.md](2026-12-03-harness.md).

## Fenêtre et sources

Du merge de la passe précédente (#374, 2026-12-03 10:02 UTC) à 11:20 : une
PR mergée, #375, acceptée du premier coup (« tout a l'air de bien marcher.
Envoie, je valide »).

- Le fil « Faire les petits nettoyages de la revue », en entier.
- GitHub : #374, #375, #381, les issues `harness`.
- La mémoire d'équipe : `MEMORY.md`.

Les contrôles #376 à #379 sont échus le 2026-12-10 : rien à mesurer.

## Trouvaille : le compte des PR lu sur une copie périmée

**Défaut.** Le fil des nettoyages a démarré à 09:25, avant le merge de #374
(10:02). Après le merge de #375, il a cherché la dernière passe dans sa copie
locale, où le plus récent audit était encore `2026-11-28-harness.md`, et a
compté 26 PR au lieu d'une. Il a ouvert #381 et posé une carte au
propriétaire pour une passe faite une heure plus tôt. `CLAUDE.md`
§ Revue périodique dit « le plus récent `.claude/audits/*-harness*.md` »
sans dire où ; le skill `harness-engineer` dit bien `origin/main`, mais il
n'est lu qu'une fois la passe lancée.

**Preuve.** `git ls-tree --name-only c095e8d^ .claude/audits/` (la copie du
fil) donne `2026-11-28-harness.md` comme dernier audit ; `origin/main` donne
`2026-12-03-harness.md`. Coût : une carte au propriétaire et ce fil.

**Remède.** Contexte, pas contrainte (une seule occurrence, sans PR perdue) :
`CLAUDE.md` § Revue périodique précise `origin/main`, après
`git fetch origin main`, en citant #381.

**Impact attendu.** Mesure : issues « Passe du harness » ouvertes alors
qu'une passe a été mergée moins de 20 PR avant. Base : 1 (#381) au
2026-12-03. Seuil : 0. Contrôle avec #376 à #379, le 2026-12-10. Repli : si
ça revient, un script `npm run` qui compte les PR depuis le dernier audit de
`origin/main`, appelé par la règle.
