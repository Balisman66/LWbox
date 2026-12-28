-- LEGAL WORLD :: reglas del juego (se ejecutan en la VM Lua del navegador).
-- El motor pasa a cada callback una tabla "p" con:
--   campos:  p.coins, p.total, p.time, p.checkpoint, p.x, p.y, p.z
--   metodos: p.addCoins(n), p.say(texto), p.setRespawn(x, y, z, indice),
--            p.boost(multiplicador, segundos), p.win(titulo, subtitulo)

local bonusEntregado = false

local function checkpoint(p, x, y, z, n)
  if p.checkpoint < n then
    p.say("Checkpoint " .. n .. "/3 guardado")
  end
  p.setRespawn(x, y, z, n)
end

onStart(function(p)
  p.say("Corre hacia el fondo y alcanza la copa")
end)

onTouch("coin", function(p)
  p.addCoins(1)
end)

onTouch("cp1", function(p) checkpoint(p, 0, 6, -96, 1) end)
onTouch("cp2", function(p) checkpoint(p, 0, 6, -148, 2) end)
onTouch("cp3", function(p) checkpoint(p, 0, 12, -194, 3) end)

onTouch("trophy", function(p)
  p.win("LO LOGRASTE", "Copa LEGAL conseguida")
end)

onTick(function(p, dt)
  if not bonusEntregado and p.total > 0 and p.coins >= p.total then
    bonusEntregado = true
    p.addCoins(10)
    p.say("¡Todas las manzanas! Bonus de EXP")
  end
end)
