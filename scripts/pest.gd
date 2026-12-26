class_name Pest
extends Node3D
## One raider of the barn. It travels to a feeding place, steals paddy until driven off, then flees.

enum State { APPROACH, FEED, FLEE }

const KINDS := {
	"bird": {"model": "Parakeet", "hp": 1, "drain": 1.1, "points": 10, "radius": 0.45, "scale": 1.15, "sound": "bird"},
	"rat": {"model": "Rat", "hp": 1, "drain": 1.3, "points": 15, "radius": 0.40, "scale": 1.3, "sound": "rat"},
	"monkey": {"model": "Macaque", "hp": 2, "drain": 2.2, "points": 30, "radius": 0.55, "scale": 1.0, "sound": "monkey"},
	"elephant": {"model": "Elephant", "hp": 10, "drain": 4.0, "points": 200, "radius": 1.25, "scale": 1.0, "sound": "elephant"},
}

var kind := "bird"
var state := State.APPROACH
var hp := 1
var angle := 0.0
var drain := 1.0
var points := 10
var radius := 0.4
var sound := "bird"
var path: Array[Vector3] = []
var lengths: Array[float] = []
var travelled := 0.0
var speed := 2.0
var time := 0.0
var stagger := 0.0
var knock := 0.0
var parts := {}
var rest := {}
var crumbs: CPUParticles3D
var dir := Vector3.BACK
var flee_velocity := Vector3.ZERO


func setup(what: String, at_angle: float, model: Node3D, pace: float) -> void:
	kind = what
	angle = at_angle
	var k: Dictionary = KINDS[what]
	hp = k["hp"]
	drain = k["drain"]
	points = k["points"]
	radius = k["radius"]
	sound = k["sound"]
	scale = Vector3.ONE * float(k["scale"])
	add_child(model)
	for child: Node in model.get_children():
		var key := String(child.name).get_slice("_", 0)
		parts[key] = child
		rest[key] = (child as Node3D).rotation
	dir = Vector3(sin(angle), 0, cos(angle))
	var side := Vector3(dir.z, 0, -dir.x)
	match kind:
		"bird":
			var start := dir * 7.0 + side * randf_range(-4, 4) + Vector3(0, randf_range(3.2, 4.0), 0)
			var goal := dir * 1.02 + Vector3(0, randf_range(2.45, 2.95), 0)
			var control := dir * 3.0 + side * randf_range(-2, 2) + Vector3(0, 2.2, 0)
			for i in 17:
				var t := i / 16.0
				path.append(start.lerp(control, t).lerp(control.lerp(goal, t), t))
			speed = 2.5
		"rat":
			var sx := signf(dir.x) if dir.x != 0.0 else 1.0
			var sz := signf(dir.z) if dir.z != 0.0 else 1.0
			var post := Vector3(sx * 0.66, 0, sz * 0.58)
			var out := Vector3(sx, 0, sz).normalized()
			path = [dir * 8.0, dir * 3.6 + side * randf_range(-0.9, 0.9), post + out * 0.62,
				post + out * 0.30, post + out * 0.28 + Vector3(0, 0.45, 0),
				post + out * 0.36 + Vector3(0, 0.80, 0), dir * 0.93 + Vector3(0, 0.785, 0)]
			speed = 1.9
		"monkey":
			path = [dir * 9.0, dir * 4.5 + side * randf_range(-1.5, 1.5), dir * 2.2,
				dir * 1.7 + Vector3(0, 1.4, 0), dir * 0.95 + Vector3(0, randf_range(1.35, 1.8), 0)]
			speed = 2.2
		"elephant":
			path = [dir * 12.0, dir * 2.85]
			speed = 0.75
	speed *= pace
	for i in path.size() - 1:
		lengths.append(path[i].distance_to(path[i + 1]))
	position = path[0]
	_face(path[1] - path[0])
	crumbs = CPUParticles3D.new()
	var grain := BoxMesh.new()
	grain.size = Vector3(0.035, 0.02, 0.06)
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(1.0, 0.8, 0.3)
	m.emission_enabled = true
	m.emission = Color(0.55, 0.38, 0.08)
	grain.material = m
	crumbs.mesh = grain
	crumbs.amount = 14
	crumbs.lifetime = 0.7
	crumbs.local_coords = false
	crumbs.direction = dir + Vector3.UP
	crumbs.spread = 40.0
	crumbs.initial_velocity_min = 0.6
	crumbs.initial_velocity_max = 1.5
	crumbs.gravity = Vector3(0, -5, 0)
	crumbs.emitting = false
	add_child(crumbs)
	match kind:
		"rat":
			crumbs.position = Vector3(0, 0.15, 0.3)
		"bird":
			crumbs.position = Vector3(0, 0.3, 0.28)
		"monkey":
			crumbs.position = Vector3(0, 0.6, 0.2)
		_:
			crumbs.position = Vector3(0, 1.0, 1.8)


## The point a stone should strike.
func centre() -> Vector3:
	match kind:
		"bird":
			return global_transform * Vector3(0, 0.25, 0)
		"rat":
			return global_transform * Vector3(0, 0.18, 0)
		"monkey":
			return global_transform * Vector3(0, 0.6, 0)
		_:
			return global_transform * Vector3(0, 1.9, 1.0)


func active() -> bool:
	return state != State.FLEE


func _face(heading: Vector3, pitch: float = 0.0) -> void:
	if Vector2(heading.x, heading.z).length() > 0.02:
		rotation = Vector3(pitch, atan2(heading.x, heading.z), 0)


## A stone landed. Returns true when this drives the raider off.
func hit() -> bool:
	hp -= 1
	knock = 0.25
	if hp <= 0:
		flee()
		return true
	if kind == "elephant":
		push_back(0.28)
	return false


func push_back(metres: float) -> void:
	if state == State.FLEE:
		return
	travelled = maxf(travelled - metres, 0.0)
	state = State.APPROACH
	stagger = 0.35 if kind != "elephant" else 0.6


func flee() -> void:
	state = State.FLEE
	time = 0.0
	crumbs.emitting = false
	var out := Vector3(position.x, 0, position.z).normalized()
	match kind:
		"bird":
			flee_velocity = out * 4.0 + Vector3(randf_range(-2, 2), 3.5, randf_range(-2, 2))
		"elephant":
			flee_velocity = out * 1.6
		_:
			flee_velocity = out * (4.5 if kind == "rat" else 4.0) + Vector3(0, 3.0, 0)


func _process(delta: float) -> void:
	time += delta
	knock = maxf(knock - delta, 0.0)
	stagger = maxf(stagger - delta, 0.0)
	var moving := 1.0
	match state:
		State.APPROACH:
			if stagger <= 0.0:
				travelled += speed * delta
			var left := travelled
			var done := true
			for i in lengths.size():
				if left <= lengths[i]:
					var t := left / maxf(lengths[i], 0.001)
					position = path[i].lerp(path[i + 1], t)
					var heading := path[i + 1] - path[i]
					if kind == "rat" and absf(heading.x) + absf(heading.z) < 0.05:
						rotation = Vector3(-PI / 2.0, atan2(-dir.x, -dir.z), 0)
					else:
						var flat := Vector3(heading.x, 0, heading.z)
						_face(flat, -0.8 if kind == "monkey" and i >= 2 else 0.0)
						if kind == "monkey" and i < 2:
							position.y += absf(sin(travelled * 3.2)) * 0.28
					done = false
					break
				left -= lengths[i]
			if done:
				_arrive()
		State.FEED:
			moving = 0.15
			var peck := maxf(sin(time * 7.0), 0.0)
			match kind:
				"bird":
					position = path[-1] + Vector3(0, sin(time * 5.0) * 0.06, 0)
					rotation = Vector3(0.25 * peck, angle + PI, 0)
					moving = 0.7
				"rat":
					rotation = Vector3(0.12 * peck, angle + PI, 0)
				"monkey":
					rotation = Vector3(-1.05 + 0.08 * peck, angle + PI, sin(time * 2.0) * 0.06)
				"elephant":
					# leans on the barn and reaches in with the trunk
					position = path[-1] + dir * (0.3 - 0.45 * maxf(sin(time * 2.6), 0.0))
		State.FLEE:
			if kind == "elephant":
				position += flee_velocity * delta
				_face(flee_velocity)
			else:
				flee_velocity.y -= (2.0 if kind == "bird" else 9.0) * delta
				position += flee_velocity * delta
				if kind != "bird" and position.y < 0.0:
					position.y = 0.0
					flee_velocity.y = 1.6
				_face(flee_velocity, rotation.x * 0.0)
				moving = 2.0
			if time > (6.0 if kind == "elephant" else 1.8):
				queue_free()
	_animate(moving, delta)


func _arrive() -> void:
	state = State.FEED
	position = path[-1]
	crumbs.emitting = true


func _animate(moving: float, _delta: float) -> void:
	if kind == "bird":
		var flap := sin(time * (22.0 if state != State.FEED else 14.0)) * 0.9 * minf(moving + 0.2, 1.0)
		if parts.has("WingL"):
			(parts["WingL"] as Node3D).rotation.z = flap
		if parts.has("WingR"):
			(parts["WingR"] as Node3D).rotation.z = -flap
		return
	var rate := 14.0 if kind == "rat" else (11.0 if kind == "monkey" else 3.6)
	var reach := 0.35 if kind == "elephant" else 0.7
	var swing := sin(time * rate) * reach * minf(moving, 1.0)
	for key: String in ["LegFL", "LegFR", "LegBL", "LegBR"]:
		if parts.has(key):
			var s := 1.0 if key in ["LegFL", "LegBR"] else -1.0
			(parts[key] as Node3D).rotation.x = swing * s
	if parts.has("Tail"):
		(parts["Tail"] as Node3D).rotation.y = sin(time * 4.0) * 0.3
	if parts.has("Head"):
		var head: Node3D = parts["Head"]
		head.rotation.x = sin(time * 2.6) * (0.2 if state == State.FEED else 0.06) - knock * 0.8
		head.rotation.y = sin(time * 1.3) * 0.12
	var squash := 1.0 + sin(knock * 25.0) * knock * 0.8
	if parts.has("Body"):
		(parts["Body"] as Node3D).scale = Vector3(squash, 2.0 - squash, squash)
