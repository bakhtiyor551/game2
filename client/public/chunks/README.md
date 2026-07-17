# Optional streamed world chunks (Stage 2)

Place authored city tiles here as:

- `chunk_000_000.glb`
- `chunk_000_001.glb`
- …

Enable loading in `World.ts` (`tryGlb: true`).  
Missing files automatically fall back to procedural generation.
