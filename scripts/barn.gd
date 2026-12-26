class_name Barn
extends Node3D
## The vee bissa asset, with the studio tools: explode, wireframe, single part, download.

const GLB := "res://assets/models/vee_bissa.glb"
const PARTS := [
	["StonePillars", "Stone pillars", "weathered granite", 0.0],
	["TimberSleepersDeck", "Sleepers & deck", "umber jak wood, coir", 0.55],
	["ClaySiloBody", "Clay silo", "anthill clay plaster", 1.15],
	["BambooLid", "Bamboo lid", "aged woven bamboo", 2.05],
	["RoofStruts", "Roof struts", "jak timber, coir", 2.65],
	["ThatchRoofCap", "Thatch roof", "straw, cadjan, coir", 3.7],
]

var meshes := {}
var info := {}
var lines := {}
var explode := 0.0
var explode_target := 0.0
var wireframe := false
var solo := ""
var shake := 0.0
var _time := 0.0
var _clay_override := StandardMaterial3D.new()


func _ready() -> void:
	var model: Node3D = (load(GLB) as PackedScene).instantiate()
	add_child(model)
	for spec: Array in PARTS:
		meshes[spec[0]] = model.find_child(spec[0], true, false)
	_clay_override.albedo_color = Color(0.90, 0.87, 0.80)
	_clay_override.roughness = 1.0
	_load_edges()


func _load_edges() -> void:
	var res: Resource = load("res://assets/models/vee_bissa_edges.res")
	var data: PackedByteArray = res.get_meta("bytes")
	var shader := Shader.new()
	shader.code = """
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never;
void vertex() {
	vec3 eye = (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.0)).xyz;
	VERTEX += normalize(eye - VERTEX) * 0.012;
}
void fragment() { ALBEDO = vec3(0.04, 0.025, 0.015); ALPHA = 0.5; }
"""
	var mat := ShaderMaterial.new()
	mat.shader = shader
	var at := 4
	for m in data.decode_u32(0):
		var length := data.decode_u32(at)
		at += 4
		var part := data.slice(at, at + length).get_string_from_utf8()
		at += length
		info[part] = {"faces": data.decode_u32(at), "quads": data.decode_u32(at + 4), "tris": data.decode_u32(at + 8)}
		at += 12
		var count := data.decode_u32(at)
		at += 4
		var floats := data.slice(at, at + count * 4).to_float32_array()
		at += count * 4
		var points := PackedVector3Array()
		points.resize(int(count / 3.0))
		for i in points.size():
			points[i] = Vector3(floats[i * 3], floats[i * 3 + 1], floats[i * 3 + 2])
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = points
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_LINES, arrays)
		var node := MeshInstance3D.new()
		node.mesh = mesh
		node.material_override = mat
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		node.visible = false
		add_child(node)
		lines[part] = node


func totals() -> Dictionary:
	var out := {"faces": 0, "quads": 0, "tris": 0}
	for part: String in info:
		for key: String in out:
			out[key] += info[part][key]
	return out


func set_wireframe(on: bool) -> void:
	wireframe = on
	_refresh()


func set_solo(part: String) -> void:
	solo = "" if solo == part else part
	_refresh()


func reset() -> void:
	wireframe = false
	solo = ""
	explode = 0.0
	explode_target = 0.0
	shake = 0.0
	rotation = Vector3.ZERO
	_refresh()
	_place()


func _refresh() -> void:
	for spec: Array in PARTS:
		var part: String = spec[0]
		var shown := solo == "" or solo == part
		var mesh: MeshInstance3D = meshes[part]
		mesh.visible = shown
		mesh.material_override = _clay_override if wireframe else null
		(lines[part] as MeshInstance3D).visible = shown and wireframe


func _place() -> void:
	for spec: Array in PARTS:
		var y: float = spec[3] * explode
		(meshes[spec[0]] as Node3D).position.y = y
		(lines[spec[0]] as Node3D).position.y = y


## The download the brief asks for: the .glb itself, byte for byte.
func download() -> String:
	var res: Resource = load("res://assets/models/vee_bissa_glb.res")
	var bytes: PackedByteArray = res.get_meta("bytes")
	if OS.has_feature("web"):
		JavaScriptBridge.download_buffer(bytes, "vee_bissa.glb", "model/gltf-binary")
		return "vee_bissa.glb  (%.1f MB) sent to your downloads" % (bytes.size() / 1048576.0)
	var f := FileAccess.open("user://vee_bissa.glb", FileAccess.WRITE)
	f.store_buffer(bytes)
	return "Saved vee_bissa.glb (%.1f MB)" % (bytes.size() / 1048576.0)


func _process(delta: float) -> void:
	_time += delta
	if absf(explode - explode_target) > 0.001:
		explode = lerpf(explode, explode_target, 1.0 - exp(-7.0 * delta))
		_place()
	shake = maxf(shake - delta * 1.8, 0.0)
	rotation.z = sin(_time * 31.0) * shake * 0.035
	rotation.x = sin(_time * 23.0) * shake * 0.02
