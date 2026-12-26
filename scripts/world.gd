class_name World
extends Node3D
## The barn's surroundings: a neutral studio, or a village clearing that goes from dawn to a monsoon night.

const DAYS := [
	{"top": Color("5a7fae"), "horizon": Color("e9c2a6"), "sun": Color("ffdcb8"), "energy": 0.85, "angle": Vector3(-30, -40, 0), "ambient": 0.74, "ground": Color(0.95, 0.92, 0.9)},
	{"top": Color("4f8fd0"), "horizon": Color("cfe4ee"), "sun": Color("fff2da"), "energy": 1.0, "angle": Vector3(-50, -30, 0), "ambient": 0.6, "ground": Color(1, 1, 1)},
	{"top": Color("3f7fc4"), "horizon": Color("e9e3c4"), "sun": Color("fff8ea"), "energy": 1.05, "angle": Vector3(-64, 20, 0), "ambient": 0.65, "ground": Color(1.0, 1.0, 0.95)},
	{"top": Color("3b3f7a"), "horizon": Color("ef8a4c"), "sun": Color("ffb078"), "energy": 0.9, "angle": Vector3(-22, 42, 0), "ambient": 0.55, "ground": Color(0.95, 0.8, 0.72)},
	{"top": Color("15234a"), "horizon": Color("46648c"), "sun": Color("b6cdff"), "energy": 1.1, "angle": Vector3(-45, 25, 0), "ambient": 1.6, "ground": Color(0.75, 0.85, 1.05)},
]

var env := Environment.new()
var sky_mat := ProceduralSkyMaterial.new()
var sun := DirectionalLight3D.new()
var studio_lights: Array[DirectionalLight3D] = []
var village := Node3D.new()
var studio := Node3D.new()
var rain := CPUParticles3D.new()
var lamps := Node3D.new()
var ground_mat := ShaderMaterial.new()
var is_studio := true
var _tween: Tween
var _library: Node3D


func _ready() -> void:
	var sky := Sky.new()
	sky.sky_material = sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	env.sky = sky
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 32.0
	sun.shadow_blur = 1.5
	add_child(sun)
	# three soft, shadowless lights: even studio light from every side
	for spec: Array in [[Vector3(-35, -35, 0), 0.62], [Vector3(-20, 70, 0), 0.42], [Vector3(-30, 190, 0), 0.45]]:
		var l := DirectionalLight3D.new()
		l.rotation_degrees = spec[0]
		l.light_energy = spec[1]
		l.light_specular = 0.2
		add_child(l)
		studio_lights.append(l)
	add_child(studio)
	add_child(village)
	_build_studio()
	_library = (load("res://assets/models/village.glb") as PackedScene).instantiate()
	_build_village()
	_build_rain()
	_build_lamps()
	set_studio(true)


func _exit_tree() -> void:
	if is_instance_valid(_library):
		_library.free()


## A copy of one root of village.glb, moved to the origin.
func prop(prop_name: String) -> Node3D:
	var copy: Node3D = _library.find_child(prop_name, true, false).duplicate()
	copy.position = Vector3.ZERO
	return copy


func _build_studio() -> void:
	var floor_mesh := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(200, 200)
	floor_mesh.mesh = plane
	var shader := Shader.new()
	shader.code = """
shader_type spatial;
render_mode unshaded, fog_disabled;
varying vec3 wp;
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
float grid(vec2 p, float cell, float w) {
	vec2 g = abs(fract(p / cell - 0.5) - 0.5) * cell;
	vec2 f = fwidth(p);
	vec2 l = 1.0 - smoothstep(vec2(w), vec2(w) + f * 1.5, g);
	return max(l.x, l.y);
}
void fragment() {
	float d = length(wp.xz);
	float fade = 1.0 - smoothstep(4.0, 16.0, d);
	vec3 base = vec3(0.585, 0.572, 0.552);
	float line = grid(wp.xz, 0.5, 0.003) * 0.35 + grid(wp.xz, 2.5, 0.008) * 0.5;
	// soft contact darkening under the four stones (drawn on the floor, not in the model)
	float contact = 0.0;
	for (int i = 0; i < 4; i++) {
		vec2 c = vec2(i < 2 ? -0.66 : 0.66, i % 2 == 0 ? -0.58 : 0.58);
		contact += (1.0 - smoothstep(0.14, 0.42, length(wp.xz - c))) * 0.22;
	}
	contact += (1.0 - smoothstep(0.3, 1.7, d)) * 0.12;
	ALBEDO = mix(base, base * 0.82, line * fade) * (1.0 - contact);
}
"""
	var m := ShaderMaterial.new()
	m.shader = shader
	floor_mesh.material_override = m
	studio.add_child(floor_mesh)


func _build_village() -> void:
	var shader := Shader.new()
	shader.code = """
shader_type spatial;
uniform sampler2D noise_tex : repeat_enable, filter_linear_mipmap;
uniform vec3 tint = vec3(1.0);
varying vec3 wp;
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	float big = texture(noise_tex, wp.xz * 0.035).r;
	float fine = texture(noise_tex, wp.xz * 0.45).r;
	float d = length(wp.xz);
	vec3 earth = mix(vec3(0.50, 0.37, 0.25), vec3(0.64, 0.50, 0.35), fine);
	vec3 grass = mix(vec3(0.18, 0.31, 0.09), vec3(0.36, 0.44, 0.15), fine);
	float g = smoothstep(4.6, 7.0, d + (big - 0.5) * 6.0);
	vec3 col = mix(earth, grass, g);
	// swept sand rings round the barn
	col *= 1.0 - 0.07 * smoothstep(0.6, 1.0, sin(d * 11.0 + big * 4.0)) * (1.0 - g);
	ALBEDO = pow(col * tint, vec3(2.2));
	ROUGHNESS = 1.0;
	SPECULAR = 0.1;
}
"""
	var noise := FastNoiseLite.new()
	noise.frequency = 0.03
	noise.fractal_octaves = 4
	var tex := NoiseTexture2D.new()
	tex.noise = noise
	tex.seamless = true
	tex.width = 256
	tex.height = 256
	ground_mat.shader = shader
	ground_mat.set_shader_parameter("noise_tex", tex)
	var ground := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(500, 500)
	ground.mesh = plane
	ground.material_override = ground_mat
	village.add_child(ground)

	var rng := RandomNumberGenerator.new()
	rng.seed = 1505
	var palms: Array[Transform3D] = []
	for i in 34:
		var a := TAU * i / 34.0 + rng.randf_range(-0.08, 0.08)
		var r := rng.randf_range(23.0, 40.0)
		var lean := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * rng.randf_range(0.8, 1.25))
		palms.append(Transform3D(lean, Vector3(sin(a) * r, 0, cos(a) * r)))
	_scatter(_mesh_of("Palm"), palms, null, true)
	for spot: Array in [[2.55, 21.0], [4.1, 23.0], [0.9, 25.0], [5.4, 22.0]]:
		var hut := prop("Hut")
		var a: float = spot[0]
		var r: float = spot[1]
		hut.position = Vector3(sin(a) * r, 0, cos(a) * r)
		hut.rotation.y = a + PI
		village.add_child(hut)

	var clumps: Array[Transform3D] = []
	for i in 1100:
		var a := rng.randf() * TAU
		var r := 7.2 + pow(rng.randf(), 1.3) * 12.0
		# leave four paths into the clearing
		if absf(wrapf(a, -PI / 4.0, PI / 4.0)) * r < 0.9:
			r += 12.0
		var turn := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * rng.randf_range(0.8, 1.35))
		clumps.append(Transform3D(turn, Vector3(sin(a) * r, 0, cos(a) * r)))
	_scatter(_mesh_of("Paddy"), clumps, null, false)

	var rock_mat := StandardMaterial3D.new()
	rock_mat.albedo_color = Color(0.36, 0.33, 0.29)
	rock_mat.roughness = 1.0
	var rock := SphereMesh.new()
	rock.radial_segments = 7
	rock.rings = 4
	rock.radius = 0.2
	rock.height = 0.3
	var pebbles: Array[Transform3D] = []
	for i in 40:
		var a := rng.randf() * TAU
		var r := rng.randf_range(3.6, 8.0)
		var tumble := Basis.from_euler(Vector3(rng.randf(), rng.randf() * TAU, rng.randf()))
		var size := Vector3.ONE * rng.randf_range(0.2, 0.7)
		pebbles.append(Transform3D(tumble.scaled(size), Vector3(sin(a) * r, 0.02, cos(a) * r)))
	_scatter(rock, pebbles, rock_mat, false)


func _mesh_of(prop_name: String) -> Mesh:
	var holder := prop(prop_name)
	var mesh: Mesh = (holder.get_child(0) as MeshInstance3D).mesh
	holder.free()
	return mesh


## Many copies of one mesh in one draw.
func _scatter(mesh: Mesh, places: Array[Transform3D], material: Material, shadows: bool) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = places.size()
	for i in places.size():
		mm.set_instance_transform(i, places[i])
	var node := MultiMeshInstance3D.new()
	node.multimesh = mm
	node.material_override = material
	if not shadows:
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	village.add_child(node)


func _build_rain() -> void:
	var streak := BoxMesh.new()
	streak.size = Vector3(0.008, 0.42, 0.008)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = Color(0.7, 0.8, 1.0, 0.35)
	streak.material = m
	rain.mesh = streak
	rain.amount = 500
	rain.lifetime = 0.7
	rain.preprocess = 0.7
	rain.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	rain.emission_box_extents = Vector3(11, 0.5, 11)
	rain.direction = Vector3(0.1, -1, 0)
	rain.spread = 2.0
	rain.gravity = Vector3.ZERO
	rain.initial_velocity_min = 13.0
	rain.initial_velocity_max = 16.0
	rain.position = Vector3(0, 9, 0)
	rain.emitting = false
	rain.visible = false
	add_child(rain)


## Oil lamps set out round the barn for the night watch.
func _build_lamps() -> void:
	add_child(lamps)
	var flame := SphereMesh.new()
	flame.radius = 0.07
	flame.height = 0.2
	flame.radial_segments = 8
	flame.rings = 4
	var glow := StandardMaterial3D.new()
	glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glow.albedo_color = Color(1.0, 0.75, 0.3)
	flame.material = glow
	var post := CylinderMesh.new()
	post.top_radius = 0.09
	post.bottom_radius = 0.04
	post.height = 0.7
	post.radial_segments = 8
	var brass := StandardMaterial3D.new()
	brass.albedo_color = Color(0.5, 0.35, 0.12)
	brass.roughness = 0.5
	post.material = brass
	for i in 4:
		var a := PI / 4.0 + i * PI / 2.0
		var at := Vector3(sin(a) * 2.9, 0, cos(a) * 2.9)
		var stand := MeshInstance3D.new()
		stand.mesh = post
		stand.position = at + Vector3(0, 0.35, 0)
		lamps.add_child(stand)
		var fire := MeshInstance3D.new()
		fire.mesh = flame
		fire.position = at + Vector3(0, 0.8, 0)
		lamps.add_child(fire)
		var light := OmniLight3D.new()
		light.position = at + Vector3(0, 1.1, 0)
		light.light_color = Color(1.0, 0.65, 0.3)
		light.light_energy = 1.4
		light.omni_range = 5.0
		lamps.add_child(light)


func set_studio(on: bool) -> void:
	is_studio = on
	if _tween:
		_tween.kill()
	studio.visible = on
	village.visible = not on
	sun.visible = not on
	for l in studio_lights:
		l.visible = on
	rain.visible = false
	rain.emitting = false
	lamps.visible = false
	if on:
		env.background_mode = Environment.BG_COLOR
		env.background_color = Color(0.66, 0.655, 0.645)
		env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		env.ambient_light_color = Color(1, 1, 1)
		env.ambient_light_energy = 0.55
		env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
		env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
		env.fog_enabled = false
	else:
		env.background_mode = Environment.BG_SKY
		env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
		env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
		env.fog_enabled = true
		env.fog_density = 0.007
		env.fog_sky_affect = 0.0
		set_time(0, true)


func set_time(index: int, instant: bool = false) -> void:
	var d: Dictionary = DAYS[index]
	var top: Color = d["top"]
	var horizon: Color = d["horizon"]
	var ground: Color = d["ground"]
	var angle: Vector3 = d["angle"]
	var duration := 0.01 if instant else 2.5
	if _tween:
		_tween.kill()
	_tween = create_tween().set_parallel()
	_tween.tween_property(sky_mat, "sky_top_color", top, duration)
	_tween.tween_property(sky_mat, "sky_horizon_color", horizon, duration)
	_tween.tween_property(sky_mat, "ground_horizon_color", horizon, duration)
	_tween.tween_property(sky_mat, "ground_bottom_color", horizon.darkened(0.15), duration)
	_tween.tween_property(env, "fog_light_color", horizon, duration)
	_tween.tween_property(env, "ambient_light_color", horizon.lerp(Color.WHITE, 0.45).lerp(top, 0.2), duration)
	_tween.tween_property(env, "ambient_light_energy", d["ambient"], duration)
	_tween.tween_property(sun, "light_color", d["sun"], duration)
	_tween.tween_property(sun, "light_energy", d["energy"], duration)
	_tween.tween_property(sun, "rotation_degrees", angle, duration)
	var from: Variant = ground_mat.get_shader_parameter("tint")
	var start := Vector3.ONE if from == null else (from as Vector3)
	_tween.tween_method(func(v: Vector3) -> void: ground_mat.set_shader_parameter("tint", v),
		start, Vector3(ground.r, ground.g, ground.b), duration)
	rain.visible = index == 4
	rain.emitting = index == 4
	lamps.visible = index >= 3
