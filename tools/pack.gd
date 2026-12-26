extends SceneTree
## godot --headless -s tools/pack.gd : packs the raw .glb (for the download button)
## and the quad edges (for the wireframe view) into resources the export keeps.

func _init() -> void:
	var glb := Resource.new()
	glb.set_meta("bytes", FileAccess.get_file_as_bytes("res://assets/models/vee_bissa.glb"))
	ResourceSaver.save(glb, "res://assets/models/vee_bissa_glb.res", ResourceSaver.FLAG_COMPRESS)
	var edges := Resource.new()
	edges.set_meta("bytes", FileAccess.get_file_as_bytes("res://tools/barn_edges.bin"))
	ResourceSaver.save(edges, "res://assets/models/vee_bissa_edges.res", ResourceSaver.FLAG_COMPRESS)
	print("packed ", glb.get_meta("bytes").size(), " ", edges.get_meta("bytes").size())
	quit()
