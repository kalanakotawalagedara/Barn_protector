extends Node3D
## Vee Bissa: Keeper of the Harvest. Game flow, orbit camera, sling, clapper and watches.

const WATCHES := [
	{"name": "I · Dawn", "tip": "Parakeets! Tap them to sling a stone.", "time": 0, "span": 26.0, "bird": 8},
	{"name": "II · Forenoon", "tip": "Rats climb the stones. Drag to circle the barn.", "time": 1, "span": 32.0, "bird": 6, "rat": 7},
	{"name": "III · Noon", "tip": "Toque macaques need two stones.", "time": 2, "span": 36.0, "bird": 5, "rat": 6, "monkey": 4},
	{"name": "IV · Dusk", "tip": "They come from every side now.", "time": 3, "span": 40.0, "bird": 9, "rat": 9, "monkey": 6},
	{"name": "V · Monsoon Night", "tip": "A wild tusker is on the way. Ten stones, or the clapper!", "time": 4, "span": 42.0, "bird": 7, "rat": 9, "monkey": 6, "elephant": 1},
]
const CLAP_COOLDOWN := 13.0
const SILO := [[0.77, 0.66], [0.95, 0.73], [1.27, 0.84], [1.85, 0.90], [2.17, 0.88], [2.75, 0.72], [3.05, 0.59], [3.18, 0.60]]

var world := World.new()
var barn := Barn.new()
var ui := UI.new()
var camera := Camera3D.new()
var raiders := Node3D.new()
var sounds := {}
var ambience := AudioStreamPlayer.new()

var screen := "title"
var yaw := 0.55
var pitch := 0.16
var yaw_speed := 0.0
var zoom := 1.0
var distance := 14.0
var turntable := true

var watch := 0
var grain := 100.0
var score := 0
var best := 0
var repelled := 0
var streak := 0
var streak_time := 0.0
var watch_time := 0.0
var queue: Array = []
var between := 0.0
var clap_wait := 0.0
var reload := 0.0
var game_over := false
var won := false
var stones_thrown := 0

var _press := Vector2.ZERO
var _pressing := false
var _dragged := false
var _touches := {}
var _pinch := 0.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_child(world)
	world.process_mode = Node.PROCESS_MODE_PAUSABLE
	add_child(barn)
	barn.process_mode = Node.PROCESS_MODE_PAUSABLE
	barn.add_to_group("player")
	add_child(raiders)
	raiders.process_mode = Node.PROCESS_MODE_PAUSABLE
	camera.fov = 36.0
	camera.near = 0.1
	camera.far = 300.0
	add_child(camera)
	camera.current = true
	add_child(ui)
	ui.chose.connect(_on_choice)
	for id: String in ["sling", "clapper", "rat", "bird", "monkey", "elephant", "thud", "drum"]:
		sounds[id] = load("res://assets/audio/%s.mp3" % id)
	for id: String in ["day", "rain"]:
		var stream: AudioStreamMP3 = load("res://assets/audio/%s.mp3" % id)
		stream.loop = true
		sounds[id] = stream
	ambience.bus = &"Music"
	ambience.volume_db = -12.0
	add_child(ambience)
	_load_best()
	get_viewport().size_changed.connect(_resize)
	_resize()
	_go_title()


func _resize() -> void:
	var window := Vector2(get_window().size)
	var factor := 1.0
	if window.y > window.x:
		factor = 2.0
	if not is_equal_approx(get_window().content_scale_factor, factor):
		get_window().content_scale_factor = factor
	ui.layout.call_deferred()


func _play_sound(id: String, db: float = 0.0, pitch_to: float = 1.0) -> void:
	var p := AudioStreamPlayer.new()
	p.stream = sounds[id]
	p.bus = &"SFX"
	p.volume_db = db
	p.pitch_scale = pitch_to
	add_child(p)
	p.finished.connect(p.queue_free)
	p.play()


func _ambience(id: String) -> void:
	if ambience.stream != sounds[id] or not ambience.playing:
		ambience.stream = sounds[id]
		ambience.play()


# ------------------------------------------------------------------ screens

func _clear_raiders() -> void:
	for p: Node in raiders.get_children():
		p.queue_free()


func _go_title() -> void:
	get_tree().paused = false
	screen = "title"
	_clear_raiders()
	barn.reset()
	world.set_studio(true)
	turntable = true
	yaw = 0.55
	pitch = 0.16
	zoom = 1.0
	ui.title_note.text = "Drag to turn the barn  ·  Space / Enter to begin"
	ui.show_screen("title")
	_ambience("day")


func _go_studio() -> void:
	screen = "studio"
	barn.reset()
	world.set_studio(true)
	turntable = true
	zoom = 1.0
	for key: String in ui.studio_toggles:
		(ui.studio_toggles[key] as Button).set_pressed_no_signal(key == "turn")
	for b: Button in ui.part_buttons.values():
		b.set_pressed_no_signal(false)
	_studio_text()
	ui.show_screen("studio")


func _studio_text() -> void:
	if barn.solo != "":
		var i: Dictionary = barn.info[barn.solo]
		for spec: Array in Barn.PARTS:
			if spec[0] == barn.solo:
				ui.studio_note.text = "%s — %s\n%d faces (%d%% quads) · %d triangles · watertight" % [
					spec[1], spec[2], i["faces"], roundi(100.0 * i["quads"] / i["faces"]), i["tris"]]
	else:
		var t := barn.totals()
		ui.studio_note.text = "Silo 1.8 m × 2.4 m · 5.4 m overall · pivot at base\n6 watertight meshes · %d%% quads · %dk triangles" % [
			roundi(100.0 * t["quads"] / t["faces"]), roundi(t["tris"] / 1000.0)]
	ui.layout.call_deferred()


func _start_game() -> void:
	get_tree().paused = false
	screen = "play"
	_clear_raiders()
	barn.reset()
	world.set_studio(false)
	turntable = false
	yaw = 0.25
	pitch = 0.22
	zoom = 1.0
	grain = 100.0
	score = 0
	repelled = 0
	streak = 0
	clap_wait = 0.0
	stones_thrown = 0
	game_over = false
	won = false
	ui.marks.floats.clear()
	ui.show_screen("play")
	_play_sound("drum", -4.0)
	_start_watch(0)


func _start_watch(index: int) -> void:
	watch = index
	watch_time = 0.0
	between = 0.0
	var w: Dictionary = WATCHES[index]
	world.set_time(w["time"], index == 0)
	_ambience("rain" if w["time"] == 4 else "day")
	queue.clear()
	var span: float = w["span"]
	var kinds: Array = []
	for kind: String in ["bird", "rat", "monkey"]:
		for i in int(w.get(kind, 0)):
			kinds.append(kind)
	kinds.shuffle()
	# every watch opens with its newcomer
	var lead: String = ["bird", "rat", "monkey", "bird", "monkey"][index]
	kinds.erase(lead)
	kinds.push_front(lead)
	for i in kinds.size():
		var at := 1.0 + span * i / kinds.size() + randf_range(-0.3, 0.3)
		var a := yaw + randf_range(-1.0, 1.0) if i < 2 else randf() * TAU
		queue.append({"at": maxf(at, 0.8), "kind": kinds[i], "angle": a})
	if w.has("elephant"):
		queue.append({"at": 14.0, "kind": "elephant", "angle": yaw + randf_range(-0.7, 0.7)})
		queue.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a["at"] < b["at"])
	ui.say("Watch " + String(w["name"]), 2.8)
	ui.hint.text = w["tip"]


func spawn(kind: String, angle: float) -> Pest:
	# keep two raiders from feeding on top of each other
	for attempt in 6:
		var crowded := false
		for other: Pest in raiders.get_children():
			if other.active() and other.kind == kind and absf(angle_difference(other.angle, angle)) < 0.45:
				crowded = true
		if not crowded:
			break
		angle += 0.55
	var pest := Pest.new()
	raiders.add_child(pest)
	pest.setup(kind, angle, world.prop(Pest.KINDS[kind]["model"]), 1.0 + watch * 0.09)
	if kind == "elephant":
		_play_sound("elephant")
		ui.say("The tusker comes!")
		ui.hint.text = "Ten stones drive it off. The clapper shoves it back."
	return pest


func _finish(victory: bool) -> void:
	if game_over:
		return
	game_over = true
	won = victory
	var bonus := roundi(grain) * 20 if victory else 0
	score += bonus
	var new_best := score > best
	if new_best:
		best = score
		_save_best()
	_play_sound("drum" if victory else "elephant", -2.0, 1.0 if victory else 0.7)
	ui.marks.rings.clear()
	ui.marks.arrows.clear()
	var body := "Raiders driven off: %d\nPaddy saved: %d%%   (bonus %d)\nScore: %d%s" % [
		repelled, roundi(grain), bonus, score, "  — a new best!" if new_best else "   ·   Best %d" % best]
	if victory:
		ui.card("The harvest is safe", "Morning comes and the bissa is still full. The village will eat until the next season.\n\n" + body, "Keep watch again", "Inspect the barn", "Title")
	else:
		ui.card("The bin is empty", "The raiders ate the harvest in watch %s.\n\n%s" % [WATCHES[watch]["name"], body], "Try again", "Inspect the barn", "Title")


func _pause() -> void:
	if screen != "play" or game_over:
		return
	get_tree().paused = true
	ui.card("Resting on the step", "Tap a raider to sling a stone. Drag (or A / D) to circle the barn. Shake the thakaya clapper (Space) to scare them all.", "Resume", "Start over", "Title")


func _resume() -> void:
	get_tree().paused = false
	ui.overlay.hide()


func _on_choice(what: String) -> void:
	if what.begins_with("part:"):
		barn.set_solo(what.trim_prefix("part:"))
		for part: String in ui.part_buttons:
			(ui.part_buttons[part] as Button).set_pressed_no_signal(barn.solo == part)
		_studio_text()
		return
	match what:
		"play":
			_start_game()
		"studio":
			_go_studio()
		"title":
			_go_title()
		"download":
			ui.studio_note.text = barn.download()
		"download_title":
			ui.title_note.text = barn.download()
			ui.layout.call_deferred()
		"turn":
			turntable = (ui.studio_toggles["turn"] as Button).button_pressed
		"explode":
			barn.explode_target = 1.0 if (ui.studio_toggles["explode"] as Button).button_pressed else 0.0
		"wire":
			barn.set_wireframe((ui.studio_toggles["wire"] as Button).button_pressed)
		"pause":
			_pause()
		"clap":
			clap()
		"card_a":
			if game_over:
				_start_game()
			else:
				_resume()
		"card_b":
			if game_over:
				_go_studio()
			else:
				_start_game()
		"card_c":
			_go_title()


# ------------------------------------------------------------------ actions

func clap() -> void:
	if screen != "play" or game_over or get_tree().paused or clap_wait > 0.0:
		return
	clap_wait = CLAP_COOLDOWN
	_play_sound("clapper", 2.0)
	barn.shake = maxf(barn.shake, 0.3)
	var ring := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 0.93
	torus.outer_radius = 1.0
	ring.mesh = torus
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = Color(1.0, 0.85, 0.4, 0.9)
	ring.material_override = m
	ring.position.y = 0.3
	add_child(ring)
	var t := create_tween().set_parallel()
	t.tween_property(ring, "scale", Vector3(9, 2, 9), 0.6).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
	t.tween_property(m, "albedo_color:a", 0.0, 0.6)
	t.chain().tween_callback(ring.queue_free)
	for p: Pest in raiders.get_children():
		if not p.active():
			continue
		if p.kind == "elephant":
			p.push_back(3.5)
		elif Vector2(p.position.x, p.position.z).length() < 5.5:
			p.flee()
			_reward(p)


func _reward(p: Pest) -> void:
	streak = streak + 1 if streak_time > 0.0 else 1
	streak_time = 2.2
	var mult := mini(1 + int((streak - 1) / 3.0), 4)
	var gain := p.points * mult
	score += gain
	repelled += 1
	var at := camera.unproject_position(p.centre())
	ui.marks.floats.append({"at": at, "text": "+%d%s" % [gain, "  x%d" % mult if mult > 1 else ""], "age": 0.0, "colour": UI.GOLD})


func _silo_radius(y: float) -> float:
	for i in SILO.size() - 1:
		if y >= SILO[i][0] and y <= SILO[i + 1][0]:
			return lerpf(SILO[i][1], SILO[i + 1][1], (y - SILO[i][0]) / (SILO[i + 1][0] - SILO[i][0]))
	return 0.0


## True when the barn stands between the eye and the point.
func hidden_by_barn(target: Vector3) -> bool:
	var eye := camera.global_position
	var length := eye.distance_to(target)
	var near := maxf(length - 7.0, 0.0)
	var d := near
	while d < length - 0.28:
		var q := eye.lerp(target, d / length)
		var r := Vector2(q.x, q.z).length()
		if q.y > 0.5 and q.y < 0.78 and absf(q.x) < 1.05 and absf(q.z) < 0.9:
			return true
		if r < _silo_radius(q.y) - 0.04:
			return true
		if q.y > 3.55 and q.y < 5.3 and r < 1.5 * (5.3 - q.y) / 1.75:
			return true
		d += 0.1
	return false


func _screen_radius(p: Pest) -> float:
	var c := p.centre()
	var edge := c + camera.global_basis.x * p.radius
	return maxf(camera.unproject_position(c).distance_to(camera.unproject_position(edge)), 40.0)


## Sling a stone at a point on the screen.
func shoot(at: Vector2) -> void:
	if screen != "play" or game_over or get_tree().paused or reload > 0.0:
		return
	reload = 0.18
	stones_thrown += 1
	var target: Pest = null
	var closest := 1e9
	for p: Pest in raiders.get_children():
		if not p.active():
			continue
		var c := p.centre()
		if camera.is_position_behind(c):
			continue
		var d := camera.unproject_position(c).distance_to(at) / _screen_radius(p)
		if d < 1.15 and d < closest and not hidden_by_barn(c):
			closest = d
			target = p
	var from := camera.global_position + camera.global_basis * Vector3(0.7, -1.6, -3.0)
	var ray_from := camera.project_ray_origin(at)
	var ray := camera.project_ray_normal(at)
	var goal := ray_from + ray * distance
	if target:
		goal = target.centre()
	else:
		var d := distance - 3.0
		while d < distance + 6.0:
			var q := ray_from + ray * d
			if q.y < 0.0 or Vector2(q.x, q.z).length() < _silo_radius(q.y):
				goal = q
				break
			d += 0.15
	var stone := MeshInstance3D.new()
	var ball := SphereMesh.new()
	ball.radius = 0.07
	ball.height = 0.13
	ball.radial_segments = 8
	ball.rings = 4
	stone.mesh = ball
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.86, 0.82, 0.74)
	m.emission_enabled = true
	m.emission = Color(0.35, 0.32, 0.27)
	stone.material_override = m
	stone.position = from
	add_child(stone)
	_play_sound("sling", -6.0, randf_range(0.9, 1.15))
	var t := create_tween()
	t.tween_method(func(k: float) -> void:
		var end := target.centre() if is_instance_valid(target) else goal
		stone.position = from.lerp(end, k) + Vector3(0, sin(k * PI) * 0.6, 0), 0.0, 1.0, 0.16)
	t.tween_callback(func() -> void:
		_impact(stone.position, target)
		stone.queue_free())


func _impact(where: Vector3, target: Pest) -> void:
	var puff := CPUParticles3D.new()
	var bit := BoxMesh.new()
	bit.size = Vector3.ONE * 0.07
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(1.0, 0.86, 0.45) if target else Color(0.72, 0.42, 0.26)
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bit.material = m
	puff.mesh = bit
	puff.amount = 14
	puff.one_shot = true
	puff.explosiveness = 1.0
	puff.lifetime = 0.45
	puff.spread = 180.0
	puff.initial_velocity_min = 1.0
	puff.initial_velocity_max = 3.0
	puff.gravity = Vector3(0, -7, 0)
	puff.position = where
	add_child(puff)
	puff.emitting = true
	get_tree().create_timer(0.8).timeout.connect(puff.queue_free)
	if is_instance_valid(target) and target.active():
		_play_sound("thud", -3.0, 1.5)
		_play_sound(target.sound, -5.0, randf_range(0.92, 1.1))
		if target.hit():
			_reward(target)
		else:
			ui.marks.floats.append({"at": camera.unproject_position(where), "text": "hit!", "age": 0.0, "colour": UI.INK})
	else:
		_play_sound("thud", -8.0)


# ------------------------------------------------------------------ input

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey:
		var key: InputEventKey = event
		if not key.pressed or key.echo:
			return
		var confirm := key.keycode in [KEY_SPACE, KEY_ENTER, KEY_KP_ENTER]
		if screen == "title" and confirm:
			_start_game()
		elif screen == "play" and confirm and not game_over and not get_tree().paused:
			clap()
		elif key.keycode == KEY_ESCAPE or key.keycode == KEY_P:
			if screen == "play" and not game_over:
				if get_tree().paused:
					_resume()
				else:
					_pause()
			elif screen == "studio":
				_go_title()
		return
	if event is InputEventScreenTouch:
		var touch: InputEventScreenTouch = event
		if touch.pressed:
			_touches[touch.index] = touch.position
		else:
			_touches.erase(touch.index)
		_pinch = 0.0
		if _touches.size() >= 2:
			_dragged = true
		return
	if event is InputEventScreenDrag:
		var drag: InputEventScreenDrag = event
		_touches[drag.index] = drag.position
		if _touches.size() >= 2:
			var spots: Array = _touches.values()
			var span: float = (spots[0] as Vector2).distance_to(spots[1])
			if _pinch > 0.0 and span > 0.0:
				zoom = clampf(zoom * _pinch / span, 0.45, 1.5)
			_pinch = span
			_dragged = true
		return
	if get_tree().paused or game_over and screen == "play":
		return
	if event is InputEventMouseButton:
		var button: InputEventMouseButton = event
		if button.button_index == MOUSE_BUTTON_WHEEL_UP and button.pressed:
			zoom = clampf(zoom * 0.9, 0.45, 1.5)
		elif button.button_index == MOUSE_BUTTON_WHEEL_DOWN and button.pressed:
			zoom = clampf(zoom * 1.1, 0.45, 1.5)
		elif button.button_index == MOUSE_BUTTON_LEFT:
			if button.pressed:
				_pressing = true
				_dragged = false
				_press = button.position
				yaw_speed = 0.0
			elif _pressing:
				_pressing = false
				if not _dragged:
					if screen == "title":
						_start_game()
					else:
						shoot(button.position)
	elif event is InputEventMouseMotion:
		var motion: InputEventMouseMotion = event
		if _pressing and _touches.size() < 2:
			if not _dragged and motion.position.distance_to(_press) > 16.0:
				_dragged = true
				turntable = false
				if screen == "studio":
					(ui.studio_toggles["turn"] as Button).set_pressed_no_signal(false)
			if _dragged:
				yaw -= motion.relative.x * 0.0085
				pitch = clampf(pitch + motion.relative.y * 0.005, -0.12, 1.25 if screen == "studio" else 0.6)
				yaw_speed = clampf(-motion.velocity.x * 0.004, -3.0, 3.0)


# ------------------------------------------------------------------ frame

func _process(delta: float) -> void:
	var paused := get_tree().paused
	if not paused:
		var turn := Input.get_axis("move_left", "move_right")
		var lift := Input.get_axis("move_down", "move_up")
		if turn != 0.0 or lift != 0.0:
			turntable = false
			yaw += turn * 2.2 * delta
			pitch = clampf(pitch + lift * 1.0 * delta, -0.12, 1.25 if screen == "studio" else 0.6)
		if turntable:
			yaw += delta * 0.28
		if not _pressing:
			yaw += yaw_speed * delta
			yaw_speed *= exp(-6.0 * delta)
	_place_camera(delta)
	if screen == "play" and not paused:
		_game_step(delta)


func _place_camera(delta: float) -> void:
	var view := get_viewport().get_visible_rect().size
	var aspect := view.x / view.y
	var tall := aspect < 1.0
	var tan_half := tan(deg_to_rad(camera.fov) * 0.5)
	var need := Vector2(3.9, 6.7)
	var free := Vector2(1, 1)
	var shift := Vector2.ZERO
	var target_y := 2.7
	match screen:
		"title":
			if tall:
				var panel := ui.title_box.size.y / view.y
				free = Vector2(1, maxf(1.0 - panel - 0.04, 0.3))
				shift = Vector2(0, (1.0 - free.y) * 0.5)
			else:
				free = Vector2(0.56, 1)
				shift = Vector2(0.2, 0)
		"studio":
			target_y = 2.7 + 1.85 * barn.explode
			need = Vector2(3.6, 6.1 + 3.6 * barn.explode)
			if tall:
				free = Vector2(1, 0.56)
				shift = Vector2(0, 0.08)
			else:
				free = Vector2(0.55, 0.82)
				shift = Vector2(0, 0.06)
		"play":
			need = Vector2(4.6, 7.4) if tall else Vector2(7.0, 6.8)
			target_y = 2.45
	var wanted := maxf(need.y / (free.y * 2.0 * tan_half), need.x / (free.x * 2.0 * tan_half * aspect)) * zoom
	distance = lerpf(distance, wanted, 1.0 - exp(-8.0 * delta))
	var offset := Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)) * distance
	var target := Vector3(0, target_y, 0)
	camera.position = target + offset
	if camera.position.y < 0.4:
		camera.position.y = 0.4
	camera.look_at(target)
	camera.h_offset = -shift.x * 2.0 * distance * tan_half * aspect
	camera.v_offset = -shift.y * 2.0 * distance * tan_half


func _game_step(delta: float) -> void:
	reload = maxf(reload - delta, 0.0)
	clap_wait = maxf(clap_wait - delta, 0.0)
	streak_time = maxf(streak_time - delta, 0.0)
	if not game_over:
		watch_time += delta
		while not queue.is_empty() and queue[0]["at"] <= watch_time:
			var next: Dictionary = queue.pop_front()
			spawn(next["kind"], next["angle"])
	var live := 0
	var feeding := 0
	ui.marks.rings.clear()
	ui.marks.arrows.clear()
	ui.marks.dots.clear()
	var view := ui.root.get_viewport_rect().size
	var left_marks := 0
	var right_marks := 0
	for p: Pest in raiders.get_children():
		if p.is_queued_for_deletion() or not p.active() or game_over:
			continue
		live += 1
		var eating := p.state == Pest.State.FEED
		if eating:
			feeding += 1
			grain -= p.drain * delta
			if p.kind == "elephant":
				barn.shake = 0.45
		var c := p.centre()
		var flat := Vector2(c.x, c.z).rotated(yaw)
		var reach := minf(flat.length() * 9.0 + 12.0, 66.0)
		var colour := Color("ff5a36") if eating else Color("ffe08a")
		ui.marks.dots.append({"at": flat.normalized() * reach, "size": 9.0 if p.kind == "elephant" else 5.0, "colour": colour})
		var at := camera.unproject_position(c)
		var inside := Rect2(Vector2.ZERO, view).grow(-24).has_point(at) and not camera.is_position_behind(c)
		if hidden_by_barn(c) or not inside:
			if eating or p.kind == "elephant" or not inside:
				var side := 1.0 if flat.x > 0.0 else -1.0
				var n := right_marks if side > 0 else left_marks
				if side > 0:
					right_marks += 1
				else:
					left_marks += 1
				if n < 4:
					ui.marks.arrows.append({"at": Vector2(view.x - 44 if side > 0 else 44.0, view.y * 0.45 + n * 56.0), "side": side})
		else:
			ui.marks.rings.append({"at": at, "size": _screen_radius(p) * 0.85, "colour": colour, "hp": p.hp})
	ui.marks.radar = not game_over

	if not game_over:
		if grain <= 0.0:
			grain = 0.0
			_finish(false)
		elif queue.is_empty() and live == 0:
			if between == 0.0:
				if watch == WATCHES.size() - 1:
					_finish(true)
				else:
					between = 3.6
					var gift := minf(18.0, 100.0 - grain)
					grain += gift
					_play_sound("drum", -5.0)
					ui.say("Watch held!" + ("\nVillagers bring paddy  +%d%%" % roundi(gift) if gift >= 1.0 else ""), 2.6)
					ui.hint.text = ""
			else:
				between -= delta
				if between <= 0.0:
					_start_watch(watch + 1)
		if watch_time > 9.0 and ui.hint.text != "" and not ui.hint.text.begins_with("Ten"):
			ui.hint.text = ""

	ui.grain_bar.value = grain
	ui.grain_bar.modulate = Color(1, 0.5, 0.4) if grain < 30.0 else Color.WHITE
	ui.grain_label.text = "Paddy %d%%" % ceili(grain) + ("   ·   %d stealing!" % feeding if feeding > 0 else "")
	ui.watch_label.text = "Watch " + String(WATCHES[watch]["name"])
	ui.score_label.text = "Score %d   ·   Best %d" % [score, maxi(best, score)]
	ui.clap_button.disabled = clap_wait > 0.0
	ui.clap_button.text = "Clapper\n%d s" % ceili(clap_wait) if clap_wait > 0.0 else "CLAPPER\nSpace"


func _load_best() -> void:
	var cfg := ConfigFile.new()
	if cfg.load("user://bissa.cfg") == OK:
		best = cfg.get_value("score", "best", 0)


func _save_best() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("score", "best", best)
	cfg.save("user://bissa.cfg")
