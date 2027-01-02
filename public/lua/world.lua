-- LEGAL WORLD :: definicion del mundo (equivalente a Workspace) escrita en Lua.
-- Unidades: 1 stud. Fisica clasica: gravedad 196.2, caminar 16, salto 50.
-- El motor expone part{}, spawn() y onTouch/onTick/onStart (ver game.lua).

local C = {
  red = "#e8453c", blue = "#2e8be6", yellow = "#ffd23f", green = "#3fbf6f",
  purple = "#8f5bd6", orange = "#ff8c3a", white = "#f2f6fa", gray = "#9aa5b1",
  dark = "#39424f", gold = "#ffc93c", lava = "#ff5a2a",
}
local P = { C.red, C.blue, C.yellow, C.green, C.purple, C.orange }

local function block(x, y, z, sx, sy, sz, color, extra)
  local t = extra or {}
  t.x, t.y, t.z = x, y, z
  t.sx, t.sy, t.sz = sx, sy, sz
  t.color = color or C.gray
  return part(t)
end

local function coin(x, y, z)
  part({ name = "coin", x = x, y = y, z = z, sx = 2.4, sy = 2.4, sz = 0.42,
         shape = "coin", color = C.gold, material = "neon", studs = false, coin = true })
end

local function coinRow(x, y, z, dx, dz, n, gap)
  for i = 0, n - 1 do
    coin(x + dx * i * gap, y, z + dz * i * gap)
  end
end

-- Monedas siguiendo la trayectoria balistica de un salto (misma fisica del motor)
local function coinArc(x0, y0, z0, vy, vz, n)
  local g = 196.2
  local total = 2 * vy / g
  for i = 1, n do
    local t = total * i / (n + 1)
    coin(x0, y0 + vy * t - 0.5 * g * t * t + 2.4, z0 + vz * t)
  end
end

local function checkpointPad(name, x, topY, z)
  block(x, topY + 0.06, z, 4.5, 0.12, 4.5, "#ffffff", {
    name = name, texture = "checkpoint", studs = false, collide = false,
  })
end

------------------------------------------------------------------------
-- 0. Baseplate, spawn y farolas
------------------------------------------------------------------------
spawn(0, 0.18, 10)
-- Baseplate ampliado (260x220): x de -130 a +130, z de -44 a +176 (top y = 0)
block(0, -1, 66, 260, 2, 220, C.gray, { studs = true })
-- Placa SpawnLocation real (modelo en SpawnPad.tsx): collider invisible de 12x12 con la cara a y = 0.16
block(0, 0.08, 10, 12, 0.16, 12, C.gray, { collide = true, transparency = 0, studs = false })
-- Casas clasicas de Roblox (modelos en ClassicScenery.tsx): colliders invisibles para no atravesarlas
local houses = {
  { -26, 24 },   -- Original junto al spawn
  { 84, 32 },    -- Este
  { -92, 72 },   -- Oeste lejana
  { -66, 140 },  -- Suroeste lejana
  { 18, 146 },   -- Sur lejana
  { 92, 120 },   -- Sureste lejana
}
for _, h in ipairs(houses) do
  block(h[1], 10, h[2], 20.6, 20, 20.6, C.gray, { collide = true, transparency = 0, studs = false })
end

-- Muro perimetral de ladrillos colorado (modelo en BaseplateWall.tsx):
-- altura 7.2 studs (~2.3 m), grosor 1.8 studs. Deja paso abierto al norte en x [-10, +10] para el parkour.
block(-130, 3.7, 66, 1.8, 7.4, 221.8, C.gray, { collide = true, transparency = 0, studs = false }) -- Oeste
block(130, 3.7, 66, 1.8, 7.4, 221.8, C.gray, { collide = true, transparency = 0, studs = false })  -- Este
block(0, 3.7, 176, 261.8, 7.4, 1.8, C.gray, { collide = true, transparency = 0, studs = false })   -- Sur
block(-70, 3.7, -44, 120, 7.4, 1.8, C.gray, { collide = true, transparency = 0, studs = false })   -- Norte-Oeste
block(70, 3.7, -44, 120, 7.4, 1.8, C.gray, { collide = true, transparency = 0, studs = false })    -- Norte-Este

for _, lz in ipairs({ 18, 2 }) do
  for _, lx in ipairs({ -11, 11 }) do
    block(lx, 2.5, lz, 1.5, 5, 1.5, C.dark)
    block(lx, 5.4, lz, 2.4, 0.8, 2.4, C.yellow, { material = "neon", studs = false })
  end
end

------------------------------------------------------------------------
-- 1. Saltos: piedras escalonadas y escalera de acceso
------------------------------------------------------------------------
-- Escalera hacia la primera plataforma roja del parkour (modelo en ParkourStairs.tsx):
-- Separada y rotada lejos de la baldosa de spawn (z = 4..16) para no quedar pegada a ella.
local redX = -5.2
local redZ = -7.8
local parkourRotY = -0.65
local sinR = math.sin(parkourRotY)
local cosR = math.cos(parkourRotY)
local stairSteps = 6
local stairTop = 1.7
local stairDepth = 0.64
local stairGap = 0.55
local stairStartLocalZ = 3.25 + stairGap + stairSteps * stairDepth
for s = 0, stairSteps - 1 do
  local sy = (s + 1) * (stairTop / stairSteps)
  local lz = stairStartLocalZ - (s + 0.5) * stairDepth
  local wx = redX + lz * sinR
  local wz = redZ + lz * cosR
  block(wx, sy / 2, wz, 4.6, sy, stairDepth + 0.04, C.gray, {
    collide = true, transparency = 0, studs = false, rotY = parkourRotY,
  })
end

for i = 0, 5 do
  local x = (i == 0) and redX or ((i % 2 == 0) and -4 or 4)
  local y = 1.2 + i * 0.8
  local z = (i == 0) and redZ or (-4 - i * 9)
  local extra = (i == 0) and { studs = true, rotY = parkourRotY } or { studs = true }
  block(x, y, z, 6.5, 1, 6.5, P[i + 1], extra)
  coin(x, y + 3.5, z)
end
block(0, 5.5, -59, 12, 1, 12, C.white, { studs = true })
coin(0, 8.8, -59.5)

------------------------------------------------------------------------
-- 2. Lava: plataformas moviles sincronizadas y una isla segura
------------------------------------------------------------------------
block(0, 4.7, -79, 26, 0.7, 30, C.lava, { name = "lava", kill = true, material = "neon", studs = false })
block(0, 5.1, -70.5, 5, 1, 5, C.yellow, { move = { axis = "x", dist = 8, speed = 1.1, phase = 0 } })
block(0, 5.1, -86.5, 5, 1, 5, C.yellow, { move = { axis = "x", dist = 8, speed = 1.1, phase = 0 } })
block(0, 5.1, -78.5, 6.5, 1, 6.5, C.green, { studs = true })
coinRow(-2.5, 9.2, -78.5, 1, 0, 3, 2.5)
block(0, 5.5, -96, 12, 1, 12, C.white, { studs = true })
checkpointPad("cp1", 0, 6, -96)
coin(4, 9.2, -97)

------------------------------------------------------------------------
-- 3. Cuchillas: puente con bloques rojos deslizantes
------------------------------------------------------------------------
block(0, 4.2, -122, 32, 0.7, 46, C.lava, { name = "lava", kill = true, material = "neon", studs = false })
block(0, 5.5, -122, 12, 1, 40, C.white, { studs = true })
for i = 0, 2 do
  block(0, 7.1, -110 - i * 11, 9, 2.2, 2, C.red, {
    name = "saw" .. i, kill = true, material = "neon", studs = false,
    move = { axis = "x", dist = 6.5, speed = 1.5, phase = i * 2.1 },
  })
end
for i = 0, 3 do
  coinRow(-4.5, 8.6, -105.5 - i * 10.5, 1, 0, 4, 3)
end
block(0, 5.5, -148, 14, 1, 12, C.white, { studs = true })
checkpointPad("cp2", 0, 6, -148)

------------------------------------------------------------------------
-- 4. Impulso: placas de salto y torre
------------------------------------------------------------------------
block(0, 6.06, -151, 4, 0.12, 4, C.yellow, {
  name = "pad1", material = "neon", studs = false, collide = false, pad = { vy = 85 },
})
coinArc(0, 6.4, -151, 85, -16, 4)
block(0, 11.5, -165, 8, 1, 8, C.green, { studs = true })
coin(-1.6, 14.8, -162)
coin(1.6, 14.8, -162)
block(0, 12.06, -166.5, 4, 0.12, 4, C.yellow, {
  name = "pad2", material = "neon", studs = false, collide = false, pad = { vy = 85 },
})
coinArc(0, 12.4, -166.5, 85, -16, 4)
block(0, 18.5, -180, 8, 1, 8, C.blue, { studs = true })
coin(0, 21.8, -178)
coin(0, 21.8, -181)
coin(0, 17.2, -186.8)
coin(0, 15.2, -189.8)
block(0, 11.5, -194, 14, 1, 12, C.white, { studs = true })
checkpointPad("cp3", 0, 12, -194)

------------------------------------------------------------------------
-- 5. Puente final
------------------------------------------------------------------------
block(0, 10.2, -214, 30, 0.7, 36, C.lava, { name = "lava", kill = true, material = "neon", studs = false })
block(0, 11.5, -214, 5, 1, 28, C.white, { studs = true })
for i = 0, 1 do
  block(0, 13.1, -208 - i * 12, 6, 2.2, 2, C.red, {
    name = "saw" .. (i + 3), kill = true, material = "neon", studs = false,
    move = { axis = "x", dist = 4.5, speed = 1.6, phase = 0.9 + i * 2.9 },
  })
end
coin(0, 13.6, -204)
coin(0, 13.6, -211)
coin(0, 13.6, -217)
coin(0, 13.6, -225)

------------------------------------------------------------------------
-- 6. Plataforma final, copa y letrero LEGAL
------------------------------------------------------------------------
block(0, 11.5, -240, 22, 1, 22, C.purple, { studs = true })
coin(0, 14.6, -232.5)
coin(-6, 14.6, -240)
coin(6, 14.6, -240)

block(0, 12.5, -246, 4, 1, 4, C.dark, { studs = true })
block(0, 13.6, -246, 1.4, 1.2, 1.4, C.dark, { shape = "cyl", material = "metal", studs = false, collide = false })
block(0, 15.4, -246, 2.8, 2.4, 2.8, C.gold, {
  name = "trophy", shape = "cyl", material = "metal", studs = false, collide = false, win = true,
})
block(-1.7, 15.6, -246, 1.1, 1.1, 1.1, C.gold, { shape = "sphere", material = "metal", studs = false, collide = false })
block(1.7, 15.6, -246, 1.1, 1.1, 1.1, C.gold, { shape = "sphere", material = "metal", studs = false, collide = false })

local sign = {
  { C.red,    { "10000", "10000", "10000", "10000", "11111" } },
  { C.yellow, { "11111", "10000", "11110", "10000", "11111" } },
  { C.green,  { "11111", "10000", "10111", "10001", "11111" } },
  { C.blue,   { "01110", "10001", "11111", "10001", "10001" } },
  { C.purple, { "10000", "10000", "10000", "10000", "11111" } },
}
for li = 1, #sign do
  local color, rows = sign[li][1], sign[li][2]
  for r = 1, #rows do
    for c = 1, 5 do
      if rows[r]:sub(c, c) == "1" then
        local px = -21.75 + (li - 1) * 9 + (c - 1) * 1.5 + 0.75
        local py = 24.5 - (r - 1) * 1.5 - 0.75
        block(px, py, -249.6, 1.5, 1.5, 1.2, color, { studs = false, collide = false })
      end
    end
  end
end

------------------------------------------------------------------------
-- 7. Islas flotantes con cesped (coinciden con ISLANDS en Trees.tsx):
--    encima crecen arboles, arbustos y rocas (InstancedMesh en Trees.tsx).
------------------------------------------------------------------------
local islands = {
  { -30, 2.5, -56, 16, 14 },
  { 30, 3.5, -62, 15, 15 },
  { -31, 7.5, -108, 15, 18 },
  { 31, 8.5, -132, 16, 16 },
  { -32, 11.5, -168, 16, 16 },
  { 33, 13, -186, 15, 14 },
  { -29, 9, -214, 14, 14 },
  { 30, 13.5, -233, 16, 16 },
  { 0, 18, -264, 34, 13 },
}
for _, isl in ipairs(islands) do
  local x, top, z, sx, sz = isl[1], isl[2], isl[3], isl[4], isl[5]
  block(x, top - 0.75, z, sx, 1.5, sz, "#48b36a", { studs = true })
  block(x, top - 2.5, z, sx - 4, 2, sz - 4, "#6b4630", { studs = false })
  block(x, top - 4.6, z, math.max(4, sx - 10), 2.2, math.max(4, sz - 10), "#553726", { studs = false })
end

------------------------------------------------------------------------
-- 8. Nubes: el cielo es un panorama equirectangular 360 real de Roblox
--    (ver Scene.tsx); se dejan solo unas nubes altas muy lejanas.
------------------------------------------------------------------------
local clouds = {
  { -46, 58, -70 }, { 52, 64, -150 }, { -58, 60, -232 }, { 60, 56, -300 },
}
for i = 1, #clouds do
  local c = clouds[i]
  block(c[1], c[2], c[3], 20, 6, 10, "#ffffff", { shape = "sphere", collide = false, transparency = 0.9, studs = false })
  block(c[1] + 10, c[2] + 2, c[3], 12, 4.5, 8, "#ffffff", { shape = "sphere", collide = false, transparency = 0.9, studs = false })
end
