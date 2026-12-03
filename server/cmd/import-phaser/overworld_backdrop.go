package main

import (
	"database/sql"
	"fmt"
	"log"
	"math"
)

const (
	backdropTileWater      = 586
	backdropTileGrass      = 592
	backdropTileGravel     = 594
	backdropTileRock       = 589
	backdropTileTree       = 605
	backdropTileSeaRock    = 587
	backdropTileTallGrass  = 598
	backdropTileFlower     = 665
	backdropTileSand       = 588
	backdropTileCliffN     = 647
	backdropTileCliffS     = 591
	backdropTileCliffW     = 243
	backdropTileCliffE     = 246
	backdropTileCliffNW    = 655
	backdropTileCliffNE    = 648
	backdropTileCliffSW    = 629
	backdropTileCliffSE    = 630
	backdropTileCliffInSW  = 634
	backdropTileCliffInSE  = 635
	backdropTileShoreN     = 616
	backdropTileShoreSandN = 684
	backdropTileShoreW     = 617
	backdropTileShoreE     = 619
	backdropTileShoreNW    = 615
	backdropTileShoreNE    = 618
)

type backdropCoord struct {
	x int
	y int
}

type backdropEllipse struct {
	cx, cy, rx, ry float64
}

var backdropOceanIslands = []backdropEllipse{
	{-28, 70, 12, 9},   // Southwest wooded island
	{-26, 110, 8, 6},   // Far SW rocky islet
	{38, 62, 10, 7},    // Bay islet between Route 21 and Cycling Road
	{178, 92, 14, 10},  // Southern archipelago island
	{248, 78, 17, 12},  // Southeast forested & hilly island
	{272, 108, 8, 6},   // Far SE rocky islet
	{276, -214, 8, 6},  // Northeast Cerulean Cape islet
}

var backdropInlandLakes = []backdropEllipse{
	{122, -152, 12, 8}, // Highland lake north of Celadon
	{234, -74, 11, 8},  // Woodland lake between Saffron and Lavender
	{38, -112, 9, 6},   // Viridian Forest pond
}

// Scenic elevated plateaus/mesas placed naturally across Kanto wilderness,
// each automatically enclosed with complete 4-sided cliff walls and corners.
var backdropElevatedPlateaus = []backdropEllipse{
	{-36, -152, 11, 14}, // West of Pewter / Victory Road foothills
	{-34, -56, 10, 11},  // West of Viridian City hills
	{-36, -214, 10, 12}, // Far NW Indigo Plateau mountain flank
	{-10, -196, 9, 14},  // East flank of Victory Road / Route 23
	{14, -214, 24, 13},  // Northwest Indigo / Pewter highlands
	{108, -212, 34, 14}, // Northern Mt. Moon massif
	{178, -212, 22, 12}, // North Cerulean mountain ridge
	{244, -148, 18, 15}, // East Rock Tunnel / Power Plant highlands
	{276, -84, 11, 14},  // Far east Lavender ridge
	{96, -86, 11, 8},    // Central rocky knoll between Pewter & Celadon
	{152, -118, 10, 8},  // Knoll west of Cerulean / Saffron
	{66, -16, 10, 7},    // Scenic elevated ridge west of Cycling Road / Celadon
	{154, 12, 10, 7},    // Southern plateau north of Fuchsia / Route 15
	{248, 77, 6, 4},     // Small elevated hill on largest SE island
}

// Recessed alpine glades carved inside the largest mountain massifs so they
// form natural grassy/wooded highland valleys completely rimmed by cliffs.
var backdropAlpineValleys = []backdropEllipse{
	{106, -212, 9, 5},  // Hidden valley inside northern Mt. Moon massif
	{176, -212, 7, 4},  // Small glade inside north Cerulean ridge
	{246, -150, 6, 5},  // Highland basin inside east Rock Tunnel range
	{14, -214, 7, 4},   // Alpine clearing north of Pewter
}

type backdropTile struct {
	x           int
	y           int
	tileImageID int64
}

func backdropHash2D(ix, iy, seed int) float64 {
	n := uint32(ix*374761393 + iy*668265263 + seed*1442695041)
	n = (n ^ (n >> 13)) * 1274126177
	n = n ^ (n >> 16)
	return float64(n&0xFFFFFF) / float64(0x1000000)
}

func backdropSmoothstep(t float64) float64 {
	return t * t * (3.0 - 2.0*t)
}

func backdropValueNoise(x, y, scale float64, seed int) float64 {
	fx := x / scale
	fy := y / scale
	ix := int(math.Floor(fx))
	iy := int(math.Floor(fy))
	tx := backdropSmoothstep(fx - float64(ix))
	ty := backdropSmoothstep(fy - float64(iy))
	v00 := backdropHash2D(ix, iy, seed)
	v10 := backdropHash2D(ix+1, iy, seed)
	v01 := backdropHash2D(ix, iy+1, seed)
	v11 := backdropHash2D(ix+1, iy+1, seed)
	v0 := v00 + (v10-v00)*tx
	v1 := v01 + (v11-v01)*tx
	return v0 + (v1-v0)*ty
}

func backdropFBM(x, y, scale float64, seed int) float64 {
	return 0.55*backdropValueNoise(x, y, scale, seed) +
		0.30*backdropValueNoise(x, y, scale*0.5, seed+17) +
		0.15*backdropValueNoise(x, y, scale*0.25, seed+31)
}

func backdropCoastY(x float64) float64 {
	type pt struct{ x, y float64 }
	pts := []pt{
		{-60, 14},
		{-10, 16},
		{20, 18},
		{55, 16},
		{80, 32},
		{110, 42},
		{150, 44},
		{172, -16}, // Vermilion Harbor bay
		{210, -26}, // Route 11 coast
		{238, 10},  // Route 13/14 coast
		{270, 8},   // Route 12/13 coast
		{295, 12},
	}
	for i := 0; i < len(pts)-1; i++ {
		if pts[i].x <= x && x <= pts[i+1].x {
			t := (x - pts[i].x) / (pts[i+1].x - pts[i].x)
			return pts[i].y + (pts[i+1].y-pts[i].y)*t
		}
	}
	return 18
}

func backdropFloorEven(v int) int {
	if v%2 == 0 {
		return v
	}
	return v - 1
}

func isCanonicalWaterTile(tid int64) bool {
	return tid == backdropTileWater ||
		tid == backdropTileShoreN ||
		tid == backdropTileShoreSandN ||
		tid == backdropTileShoreW ||
		tid == backdropTileShoreE ||
		tid == backdropTileShoreNW ||
		tid == backdropTileShoreNE
}

func isCanonicalMountainTile(tid int64) bool {
	switch tid {
	case backdropTileRock,
		backdropTileCliffN, backdropTileCliffS,
		backdropTileCliffW, backdropTileCliffE,
		backdropTileCliffNW, backdropTileCliffNE,
		backdropTileCliffSW, backdropTileCliffSE,
		backdropTileCliffInSW, backdropTileCliffInSE:
		return true
	}
	return false
}

func classifyOverworldBackdropBiome(x, y int) string {
	bx := float64(backdropFloorEven(x))
	by := float64(backdropFloorEven(y))
	nCoast := (backdropFBM(bx, by, 22.0, 101) - 0.5) * 14.0

	// Northeast sea wrapping smoothly around Cerulean Cape (north of Route 9/10)
	if by < -190 && bx >= 198 {
		isl := backdropOceanIslands[6]
		d := math.Pow((bx-isl.cx)/isl.rx, 2) + math.Pow((by-isl.cy)/isl.ry, 2) + (backdropFBM(bx, by, 8.0, 77)-0.5)*0.40
		if d < 0.85 {
			return "island"
		}
		capeCurve := -194.0 + nCoast*0.35
		if bx < 214 {
			capeCurve -= (214.0 - bx) * 0.6
		}
		if by < capeCurve || bx >= 260+nCoast*0.3 {
			return "water"
		}
	}

	// Southern sea + organic Vermilion Harbor cove
	cyLine := backdropCoastY(bx) + nCoast
	isSouthOcean := by > cyLine
	vermilionCove := math.Pow((bx-202.0)/34.0, 2) + math.Pow((by-8.0)/34.0, 2) + (backdropFBM(bx, by, 14.0, 131)-0.5)*0.45
	if vermilionCove < 1.0 && by > -26+nCoast*0.4 {
		isSouthOcean = true
	}
	if bx >= 20 && bx <= 59 && by <= 16+nCoast*0.4 {
		isSouthOcean = false
	}

	if isSouthOcean {
		for _, isl := range backdropOceanIslands[:6] {
			d := math.Pow((bx-isl.cx)/isl.rx, 2) + math.Pow((by-isl.cy)/isl.ry, 2) + (backdropFBM(bx, by, 10.0, 55)-0.5)*0.42
			if d < 0.84 {
				return "island"
			}
		}
		return "water"
	}

	for _, lake := range backdropInlandLakes {
		d := math.Pow((bx-lake.cx)/lake.rx, 2) + math.Pow((by-lake.cy)/lake.ry, 2) + (backdropFBM(bx, by, 9.0, 88)-0.5)*0.40
		if d < 0.85 {
			return "water"
		}
	}

	// Woodland / meadow split (elevated plateaus are layered on a dedicated mask)
	if backdropFBM(bx, by, 18.0, 303) > 0.52 {
		return "meadow"
	}
	return "forest"
}

func isBackdropPlateauSeed(x, y int, biome string) bool {
	if biome == "water" {
		return false
	}
	bx := float64(backdropFloorEven(x))
	by := float64(backdropFloorEven(y))

	// Check explicit scenic elevated plateaus (including the SE island hill)
	for i, p := range backdropElevatedPlateaus {
		if i == len(backdropElevatedPlateaus)-1 && biome != "island" {
			continue
		}
		if i < len(backdropElevatedPlateaus)-1 && biome == "island" {
			continue
		}
		warp := (backdropFBM(bx, by, 12.0, 211+i*13) - 0.5) * 0.42
		d := math.Pow((bx-p.cx)/p.rx, 2) + math.Pow((by-p.cy)/p.ry, 2) + warp
		if d < 0.90 {
			// Carve scenic alpine valleys inside the largest massifs
			for vi, v := range backdropAlpineValleys {
				vw := (backdropFBM(bx, by, 8.0, 317+vi*11) - 0.5) * 0.35
				vd := math.Pow((bx-v.cx)/v.rx, 2) + math.Pow((by-v.cy)/v.ry, 2) + vw
				if vd < 0.85 {
					return false
				}
			}
			return true
		}
	}

	if biome == "island" {
		return false
	}

	// Additional organic northern highland ridges
	mNoise := backdropFBM(bx, by, 20.0, 202)
	if by < -184.0+(mNoise-0.5)*22.0 && mNoise > 0.44 {
		return true
	}
	return false
}

// cleanBinaryMask removes 1-tile spikes/necks and fills 1-tile pinholes on
// editable (non-canonical) cells so 9-slice cliff and shoreline autotiling
// always forms complete, cleanly closed edges on all 4 sides.
func cleanBinaryMask(mask []bool, editable []bool, w, h int, passes int) {
	next := make([]bool, len(mask))
	at := func(x, y int) bool {
		if x < 0 || x >= w || y < 0 || y >= h {
			return false
		}
		return mask[y*w+x]
	}

	for p := 0; p < passes; p++ {
		// Step 1: Close 1-tile gaps & diagonal pinches
		copy(next, mask)
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				i := y*w + x
				if !editable[i] || mask[i] {
					continue
				}
				n, s, west, e := at(x, y-1), at(x, y+1), at(x-1, y), at(x+1, y)
				if (n && s) || (west && e) {
					next[i] = true
				}
			}
		}
		copy(mask, next)

		// Step 2: Erode 1-tile spikes / thin peninsulas (require at least one 2x2 support block)
		copy(next, mask)
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				i := y*w + x
				if !editable[i] || !mask[i] {
					continue
				}
				in2x2 := (at(x-1, y) && at(x, y-1) && at(x-1, y-1)) ||
					(at(x+1, y) && at(x, y-1) && at(x+1, y-1)) ||
					(at(x-1, y) && at(x, y+1) && at(x-1, y+1)) ||
					(at(x+1, y) && at(x, y+1) && at(x+1, y+1))
				if !in2x2 {
					next[i] = false
				}
			}
		}
		copy(mask, next)
	}
}

func generateOverworldBackdropTiles(existing map[backdropCoord]int64, minX, maxX, minY, maxY int) []backdropTile {
	if len(existing) == 0 || minX > maxX || minY > maxY {
		return nil
	}
	w := maxX - minX + 1
	h := maxY - minY + 1
	idx := func(x, y int) int { return (y-minY)*w + (x - minX) }

	biome := make([]string, w*h)
	editable := make([]bool, w*h)
	waterMask := make([]bool, w*h)
	elevMask := make([]bool, w*h)

	for y := minY; y <= maxY; y++ {
		for x := minX; x <= maxX; x++ {
			i := idx(x, y)
			if tid, ok := existing[backdropCoord{x, y}]; ok {
				if isCanonicalWaterTile(tid) {
					biome[i] = "water"
					waterMask[i] = true
				} else if isCanonicalMountainTile(tid) {
					biome[i] = "existing_mountain"
					elevMask[i] = true
				} else {
					biome[i] = "existing_land"
				}
			} else {
				editable[i] = true
				b := classifyOverworldBackdropBiome(x, y)
				biome[i] = b
				if b == "water" {
					waterMask[i] = true
				}
				if isBackdropPlateauSeed(x, y, b) {
					elevMask[i] = true
				}
			}
		}
	}

	// Seamlessly extend canonical exposed rock (589) edges outward by 3-5 tiles
	// so every canonical mountain border wraps cleanly into a closed cliff face.
	for y := minY; y <= maxY; y++ {
		for x := minX; x <= maxX; x++ {
			tid, ok := existing[backdropCoord{x, y}]
			if !ok || tid != backdropTileRock {
				continue
			}
			// Check if this canonical 589 touches any empty (editable) tile
			touchesVoid := false
			for _, d := range [][2]int{{0, -1}, {0, 1}, {-1, 0}, {1, 0}} {
				nx, ny := x+d[0], y+d[1]
				if nx >= minX && nx <= maxX && ny >= minY && ny <= maxY && editable[idx(nx, ny)] {
					touchesVoid = true
					break
				}
			}
			if !touchesVoid {
				continue
			}
			radius := 3
			if backdropHash2D(x/3, y/3, 919) > 0.45 {
				radius = 4
			}
			for dy := -radius; dy <= radius; dy++ {
				for dx := -radius; dx <= radius; dx++ {
					if dx*dx+dy*dy > radius*radius+2 {
						continue
					}
					nx, ny := x+dx, y+dy
					if nx < minX || nx > maxX || ny < minY || ny > maxY {
						continue
					}
					ni := idx(nx, ny)
					if editable[ni] && !waterMask[ni] {
						elevMask[ni] = true
					}
				}
			}
		}
	}

	// Smooth water mask and elevated terrain mask so all 4-sided edges & corners close cleanly
	cleanBinaryMask(waterMask, editable, w, h, 3)

	// Keep a 1-tile land margin between elevated terrain and open water so cliffs sit on land
	for y := minY; y <= maxY; y++ {
		for x := minX; x <= maxX; x++ {
			i := idx(x, y)
			if !editable[i] || !elevMask[i] {
				continue
			}
			if waterMask[i] {
				elevMask[i] = false
				continue
			}
			nearW := false
			for dy := -1; dy <= 1 && !nearW; dy++ {
				for dx := -1; dx <= 1; dx++ {
					nx, ny := x+dx, y+dy
					if nx >= minX && nx <= maxX && ny >= minY && ny <= maxY && waterMask[idx(nx, ny)] {
						nearW = true
						break
					}
				}
			}
			if nearW {
				elevMask[i] = false
			}
		}
	}

	// Smooth elevated mask so every elevated region is at least 2x2 everywhere with no thin spikes
	cleanBinaryMask(elevMask, editable, w, h, 4)

	// Re-enforce no elevated tile on water after smoothing
	for i := range elevMask {
		if editable[i] && waterMask[i] {
			elevMask[i] = false
		}
	}

	// Compute interior flat plateau tops: cells strictly >= 2 tiles inside an elevated
	// plateau that can hold lush highland grass, trees, and flowers (or rocky summits).
	// Note: we keep a solid 2-tile rock/cliff rim around every plateau so all 4 sides
	// are completely enclosed by cliff walls.
	waterAt := func(x, y int) bool {
		if x < minX || x > maxX || y < minY || y > maxY {
			return true
		}
		return waterMask[idx(x, y)]
	}
	elevAt := func(x, y int) bool {
		if x < minX || x > maxX || y < minY || y > maxY {
			return false
		}
		return elevMask[idx(x, y)]
	}
	isSandAt := func(x, y int) bool {
		if x < minX || x > maxX || y < minY || y > maxY {
			return false
		}
		i := idx(x, y)
		if !editable[i] {
			return existing[backdropCoord{x, y}] == backdropTileSand
		}
		if waterMask[i] || elevMask[i] || biome[i] != "island" {
			return false
		}
		for dy := -2; dy <= 2; dy++ {
			for dx := -2; dx <= 2; dx++ {
				if dx*dx+dy*dy <= 5 && waterAt(x+dx, y+dy) {
					return true
				}
			}
		}
		return false
	}

	out := make([]backdropTile, 0, w*h-len(existing))
	for y := minY; y <= maxY; y++ {
		for x := minX; x <= maxX; x++ {
			i := idx(x, y)
			if !editable[i] {
				continue
			}

			var tid int64
			switch {
			case waterMask[i]:
				nLand := !waterAt(x, y-1)
				wLand := !waterAt(x-1, y)
				eLand := !waterAt(x+1, y)
				switch {
				case nLand && wLand:
					tid = backdropTileShoreNW
				case nLand && eLand:
					tid = backdropTileShoreNE
				case nLand:
					if isSandAt(x, y-1) {
						tid = backdropTileShoreSandN
					} else {
						tid = backdropTileShoreN
					}
				case wLand && !eLand:
					tid = backdropTileShoreW
				case eLand && !wLand:
					tid = backdropTileShoreE
				default:
					if backdropFBM(float64(backdropFloorEven(x)), float64(backdropFloorEven(y)), 12.0, 404) > 0.80 {
						tid = backdropTileSeaRock
					} else {
						tid = backdropTileWater
					}
				}

			case elevMask[i]:
				// Complete 4-sided + corner elevated terrain autotiling
				n := elevAt(x, y-1)
				s := elevAt(x, y+1)
				west := elevAt(x-1, y)
				e := elevAt(x+1, y)
				sw := elevAt(x-1, y+1)
				se := elevAt(x+1, y+1)

				switch {
				case !n && !west:
					tid = backdropTileCliffNW
				case !n && !e:
					tid = backdropTileCliffNE
				case !s && !west:
					tid = backdropTileCliffSW
				case !s && !e:
					tid = backdropTileCliffSE
				case !n:
					tid = backdropTileCliffN
				case !s:
					tid = backdropTileCliffS
				case !west:
					tid = backdropTileCliffW
				case !e:
					tid = backdropTileCliffE
				case !sw:
					tid = backdropTileCliffInSW
				case !se:
					tid = backdropTileCliffInSE
				default:
					tid = backdropTileRock
				}

			case biome[i] == "island":
				if isSandAt(x, y) {
					tid = backdropTileSand
				} else {
					bx := float64(backdropFloorEven(x))
					by := float64(backdropFloorEven(y))
					tNoise := backdropFBM(bx, by, 7.0, 505)
					dNoise := backdropFBM(float64(x), float64(y), 5.0, 555)
					switch {
					case tNoise > 0.54:
						tid = backdropTileTree
					case dNoise > 0.68:
						tid = backdropTileFlower
					case dNoise > 0.54:
						tid = backdropTileTallGrass
					default:
						tid = backdropTileGrass
					}
				}

			default:
				// Rich, natural mix of trees, grassy glades, tall grass, and flowers.
				// Keep a 1-tile grass/flower/tall-grass skirt directly beside cliff bases
				// so elevated terrain stands out crisply against the surrounding ground.
				nearCliff := elevAt(x, y-1) || elevAt(x, y+1) || elevAt(x-1, y) || elevAt(x+1, y)
				bx := float64(backdropFloorEven(x))
				by := float64(backdropFloorEven(y))
				grove := backdropFBM(bx, by, 12.0, 808)
				clearing := backdropFBM(bx, by, 22.0, 303)
				detail := backdropFBM(float64(x), float64(y), 6.0, 707)

				if nearCliff {
					switch {
					case detail > 0.72:
						tid = backdropTileFlower
					case detail > 0.56:
						tid = backdropTileTallGrass
					default:
						tid = backdropTileGrass
					}
				} else if biome[i] == "meadow" {
					// Open sunny meadows with scattered tree copses, tall grass, and wildflowers
					copse := backdropFBM(bx, by, 7.0, 909)
					switch {
					case grove > 0.62 || copse > 0.74:
						tid = backdropTileTree
					case detail > 0.68:
						tid = backdropTileFlower
					case detail > 0.48:
						tid = backdropTileTallGrass
					default:
						tid = backdropTileGrass
					}
				} else {
					// Lush Kanto woodlands with winding grassy clearings, tall grass, and flowers
					switch {
					case clearing > 0.44 && grove < 0.52:
						switch {
						case detail > 0.68:
							tid = backdropTileFlower
						case detail > 0.48:
							tid = backdropTileTallGrass
						default:
							tid = backdropTileGrass
						}
					case grove < 0.34:
						if detail > 0.54 {
							tid = backdropTileTallGrass
						} else {
							tid = backdropTileGrass
						}
					default:
						tid = backdropTileTree
					}
				}
			}
			out = append(out, backdropTile{x: x, y: y, tileImageID: tid})
		}
	}
	return out
}

func stageOverworldBackdropTiles(stmt *sql.Stmt, existing map[backdropCoord]int64, minX, maxX, minY, maxY int) (int, error) {
	tiles := generateOverworldBackdropTiles(existing, minX, maxX, minY, maxY)
	for _, t := range tiles {
		if _, err := stmt.Exec(
			t.x,
			t.y,
			t.tileImageID,
			nil,   // local_x
			nil,   // local_y
			nil,   // map_id (unified overworld)
			nil,   // source_map_id (decorative backdrop)
			0,     // collision_type = 0 (impassable border terrain)
			0,     // raw_foot_tile_id
			0,     // raw_encounter_tile_id
			false, // talk_over_tile
		); err != nil {
			return 0, fmt.Errorf("stage overworld backdrop tile (%d,%d): %w", t.x, t.y, err)
		}
	}
	log.Printf("  -> Staged %d natural overworld backdrop tiles inside [%d..%d, %d..%d]", len(tiles), minX, maxX, minY, maxY)
	return len(tiles), nil
}
