# TruckSort

Original puzzle game: trucks full of scrambled colored cubes sit inside a conveyor loop. Tap a truck to send its top color out the back onto the belt; every mini cube rides on its own and drops into any truck whose top color matches. Sort every truck to 4 blocks of one color before the loop jams.

- Research on the reference game: [docs/RESEARCH.md](docs/RESEARCH.md)
- Game design + expansion ideas: [docs/DESIGN.md](docs/DESIGN.md)
- Tech plan + milestones: [docs/PLAN.md](docs/PLAN.md)

## Run
```
npm install
npm run dev      # open the printed URL (use --host to test on your phone on the same Wi-Fi)
npm run sim      # bot plays every level headlessly and reports win/lose
npm run build    # static build in dist/
```

Play online: https://gerardogrimaldi.github.io/TruckSort/ — every push to `main` is
built and published by `.github/workflows/deploy.yml` (GitHub Pages, source: GitHub Actions).

## Controls
Tap the front crate of a column to pour it onto the ring. Restart button top-right.
