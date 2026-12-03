package main

import "testing"

func TestGenerateOverworldBackdropTilesFillsOnlyEmptyBoundingBoxCoords(t *testing.T) {
	existing := map[backdropCoord]int64{
		{0, 0}: backdropTileGrass,
		{2, 2}: backdropTileWater,
	}
	tiles := generateOverworldBackdropTiles(existing, 0, 2, 0, 2)
	if len(tiles) != 7 {
		t.Fatalf("expected 7 backdrop tiles in 3x3 box with 2 existing, got %d", len(tiles))
	}
	seen := make(map[backdropCoord]bool, len(tiles))
	for _, tile := range tiles {
		coord := backdropCoord{tile.x, tile.y}
		if _, exists := existing[coord]; exists {
			t.Fatalf("backdrop overwrote existing coordinate %v", coord)
		}
		if seen[coord] {
			t.Fatalf("duplicate backdrop coordinate %v", coord)
		}
		if tile.tileImageID <= 0 {
			t.Fatalf("invalid tileImageID %d at %v", tile.tileImageID, coord)
		}
		seen[coord] = true
	}
}

func TestElevatedBackdropTerrainIsCompletedOnAllSides(t *testing.T) {
	// Test a region containing a scenic elevated plateau (centered around 96, -86)
	existing := map[backdropCoord]int64{
		{75, -105}: backdropTileGrass,
		{120, -65}: backdropTileGrass,
	}
	tiles := generateOverworldBackdropTiles(existing, 75, 120, -105, -65)
	grid := make(map[backdropCoord]int64, len(tiles)+len(existing))
	for k, v := range existing {
		grid[k] = v
	}
	for _, tile := range tiles {
		grid[backdropCoord{tile.x, tile.y}] = tile.tileImageID
	}

	var cliffEdges int
	for _, tile := range tiles {
		if tile.tileImageID == backdropTileCliffN ||
			tile.tileImageID == backdropTileCliffS ||
			tile.tileImageID == backdropTileCliffW ||
			tile.tileImageID == backdropTileCliffE {
			cliffEdges++
		}
		if tile.tileImageID != backdropTileRock {
			continue
		}
		for _, d := range [][2]int{{0, -1}, {0, 1}, {-1, 0}, {1, 0}} {
			nt, ok := grid[backdropCoord{tile.x + d[0], tile.y + d[1]}]
			if ok && !isCanonicalMountainTile(nt) {
				t.Fatalf("raw rock tile at (%d,%d) borders non-mountain tile %d at (%d,%d)",
					tile.x, tile.y, nt, tile.x+d[0], tile.y+d[1])
			}
		}
	}
	if cliffEdges == 0 {
		t.Fatalf("expected enclosed elevated plateau with cliff edges on all sides")
	}
}
