# The World Today — 29 November 2026 in one image

[![make.fun](https://make.fun/badge/news-image-20261129.svg)](https://make.fun/bounty/news-image-20261129)
[![rank](https://make.fun/badge/news-image-20261129/khsaleh0810-rgb/news-image-20261129-01/rank.svg)](https://make.fun/bounty/news-image-20261129)
[![reward](https://make.fun/badge/news-image-20261129/khsaleh0810-rgb/news-image-20261129-01/reward.svg)](https://make.fun/bounty/news-image-20261129)

A make.fun entry for **"Sum up 29 November's world news in one image"**
([`news-image-20261129`](https://make.fun/bounty/news-image-20261129)).

`main.ts` (Node 22, standard library only) draws a one-page newspaper
front page — masthead, lead story, four more stories, an "also in the news"
strip — and writes it to `/output/entry.png`. No network at runtime: every
word of news is baked into the program, and the picture is rendered pixel by
pixel with a built-in 5x7 bitmap font and a hand-rolled PNG encoder. Two
runs write byte-identical output.

## The day it sums up

Sunday 29 November 2026:

- **Spain votes** — snap general election, 38.7 million eligible, 350
  Congress seats; the conservative People's Party tipped to win, with Vox
  poised to be kingmaker.
- **Taiwan** — the opposition KMT takes 11 of 22 mayor and county posts;
  the nuclear referendum passes, 62% to 38%.
- **Strait of Hormuz** — US forces disable the blockade-runner
  *Pacific Archer*; Iran threatens action "from the air and sea".
- **Myanmar** — military airstrikes kill about 60, including 21 at a
  wedding in Moe Bye, five of them children.
- **Kuwait** — drone debris kills two Italian technicians at a military
  site; a Kuwaiti and a Pakistani are wounded.
- Also: hackers breach Cloud One, the US Air Force's flagship cloud
  platform; a blast at an Afghan school explosives depot kills 10 and
  wounds 110; Spain reach the Davis Cup final.

Sources: Reuters, The Hindu, CENTCOM, Le Monde, The Economist.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Writes `out/entry.png` — 1024x1024 PNG, under 1 MiB, identical on every run.
