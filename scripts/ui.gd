class_name UI
extends CanvasLayer
## All screens: title, studio inspector, play HUD, pause and result.

signal chose(what: String)

const INK := Color("fbf1dc")
const PAPER := Color("2a1b12")
const GOLD := Color("f0b843")
const CLAY := Color("b4532c")

var root := Control.new()
var title_box: PanelContainer
var studio_top: PanelContainer
var studio_bar: PanelContainer
var studio_parts: PanelContainer
var studio_toggles := {}
var part_buttons := {}
var studio_note: Label
var hud := Control.new()
var grain_bar: ProgressBar
var grain_label: Label
var watch_label: Label
var score_label: Label
var clap_button: Button
var pause_button: Button
var banner: Label
var hint: Label
var overlay: ColorRect
var card_title: Label
var card_body: Label
var card_primary: Button
var card_secondary: Button
var card_tertiary: Button
var play_button: Button
var title_note: Label
var marks := Marks.new()
var title_font: Font
var _banner_tween: Tween


class Marks extends Control:
	## Aim rings, hidden-raider arrows, floating scores and the little top-down radar.
	var rings: Array = []
	var arrows: Array = []
	var floats: Array = []
	var dots: Array = []
	var radar := false
	var font: Font
	var pulse := 0.0

	func _process(delta: float) -> void:
		pulse += delta
		for f: Dictionary in floats:
			f["age"] += delta
		floats = floats.filter(func(f: Dictionary) -> bool: return f["age"] < 0.9)
		queue_redraw()

	func _draw() -> void:
		for r: Dictionary in rings:
			var at: Vector2 = r["at"]
			var reach: float = r["size"] * (1.0 + 0.08 * sin(pulse * 9.0))
			var colour: Color = r["colour"]
			for i in 4:
				var a := pulse * 1.5 + i * PI / 2.0
				draw_arc(at, reach, a, a + 0.8, 8, Color(0.1, 0.05, 0.02, 0.8), 7.0, true)
				draw_arc(at, reach, a, a + 0.8, 8, colour, 3.5, true)
			var hp: int = r["hp"]
			if hp > 1:
				for i in hp:
					draw_circle(at + Vector2((i - (hp - 1) / 2.0) * 12.0, -reach - 12.0), 5.0, colour)
		for a: Dictionary in arrows:
			var at: Vector2 = a["at"]
			var d: float = a["side"]
			var s := 1.0 + 0.15 * sin(pulse * 8.0)
			var tri := PackedVector2Array([at + Vector2(26 * d, 0) * s, at + Vector2(-8 * d, -22) * s, at + Vector2(-8 * d, 22) * s])
			draw_colored_polygon(tri, Color("ff6a3d"))
			draw_polyline(tri + PackedVector2Array([tri[0]]), Color("2a1b12"), 3.0, true)
		for f: Dictionary in floats:
			var age: float = f["age"]
			var at: Vector2 = f["at"] + Vector2(-60, -40.0 * age - 20.0)
			var alpha := clampf(2.0 - age * 2.2, 0.0, 1.0)
			draw_string_outline(font, at, f["text"], HORIZONTAL_ALIGNMENT_CENTER, 120, 28, 8, Color(0.1, 0.05, 0.02, alpha))
			draw_string(font, at, f["text"], HORIZONTAL_ALIGNMENT_CENTER, 120, 28, Color(f["colour"], alpha))
		if radar:
			var c := Vector2(92, size.y - 92)
			draw_circle(c, 72, Color(0.13, 0.08, 0.05, 0.78))
			draw_arc(c, 72, 0, TAU, 48, Color("f0b843"), 3.0, true)
			# the wedge you can see
			draw_colored_polygon(PackedVector2Array([c, c + Vector2(-42, 58), c + Vector2(42, 58)]), Color(1, 0.9, 0.6, 0.16))
			draw_circle(c, 13, Color("b4532c"))
			for d: Dictionary in dots:
				var p: Vector2 = d["at"]
				draw_circle(c + p, d["size"] + 2.0, Color(0, 0, 0, 0.6))
				draw_circle(c + p, d["size"], d["colour"])


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	title_font = load("res://assets/fonts/YatraOne-Regular.ttf")
	root.theme = _theme()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build_hud()
	_build_title()
	_build_studio()
	_build_card()


func _box(colour: Color, pad: int, radius: int = 12, border: Color = Color.TRANSPARENT) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = colour
	box.set_corner_radius_all(radius)
	box.set_content_margin_all(pad)
	if border.a > 0.0:
		box.border_color = border
		box.set_border_width_all(2)
	return box


func _theme() -> Theme:
	var t := Theme.new()
	t.default_font_size = 22
	t.set_constant("line_spacing", "Label", -12)
	t.set_color("font_color", "Label", INK)
	t.set_stylebox("panel", "PanelContainer", _box(Color(PAPER, 0.9), 16, 16, Color(GOLD, 0.55)))
	t.set_stylebox("normal", "Button", _box(Color("4a2f1f"), 12, 10, Color(GOLD, 0.45)))
	t.set_stylebox("hover", "Button", _box(Color("6a432b"), 12, 10, GOLD))
	t.set_stylebox("pressed", "Button", _box(CLAY, 12, 10, GOLD))
	t.set_stylebox("hover_pressed", "Button", _box(CLAY.lightened(0.1), 12, 10, GOLD))
	t.set_stylebox("disabled", "Button", _box(Color("33251c"), 12, 10))
	t.set_stylebox("focus", "Button", _box(Color.TRANSPARENT, 12, 10, Color.WHITE))
	for state: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		t.set_color(state, "Button", INK)
	t.set_color("font_disabled_color", "Button", Color(INK, 0.45))
	t.set_stylebox("background", "ProgressBar", _box(Color("150c07"), 0, 8, Color(GOLD, 0.4)))
	t.set_stylebox("fill", "ProgressBar", _box(GOLD, 0, 8))
	return t


func _label(text: String, size: int, colour: Color = INK, heading: bool = false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", colour)
	if heading:
		l.add_theme_font_override("font", title_font)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _button(text: String, what: String, size: int = 22) -> Button:
	var b := Button.new()
	b.text = text
	b.add_theme_font_size_override("font_size", size)
	b.pressed.connect(func() -> void: chose.emit(what))
	return b


func _primary(b: Button) -> void:
	b.add_theme_stylebox_override("normal", _box(GOLD, 14, 12))
	b.add_theme_stylebox_override("hover", _box(GOLD.lightened(0.2), 14, 12))
	b.add_theme_stylebox_override("pressed", _box(GOLD.darkened(0.2), 14, 12))
	for state: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(state, PAPER)


func _wrap(text: String, size: int, width: float, colour: Color = INK) -> Label:
	var l := _label(text, size, colour)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = width
	return l


func _build_title() -> void:
	title_box = PanelContainer.new()
	root.add_child(title_box)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	title_box.add_child(col)
	col.add_child(_label("VEE BISSA", 64, GOLD, true))
	col.add_child(_label("Keeper of the Harvest", 26, INK, true))
	col.add_child(_wrap("A 16th-century Sri Lankan grain barn, raised on stone. Keep the paddy safe through five watches.", 19, 380, Color(INK, 0.82)))
	play_button = _button("Guard the Harvest", "play", 28)
	_primary(play_button)
	col.add_child(play_button)
	col.add_child(_button("Inspect the barn (3D studio)", "studio"))
	col.add_child(_button("Download .glb", "download_title"))
	title_note = _wrap("Drag to turn the barn  ·  Space / Enter to begin", 16, 380, Color(INK, 0.65))
	col.add_child(title_note)


func _build_studio() -> void:
	studio_top = PanelContainer.new()
	root.add_child(studio_top)
	var col := VBoxContainer.new()
	studio_top.add_child(col)
	col.add_child(_label("Vee bissa · studio", 28, GOLD, true))
	studio_note = _wrap("", 16, 300, Color(INK, 0.85))
	col.add_child(studio_note)

	studio_parts = PanelContainer.new()
	root.add_child(studio_parts)
	var grid := GridContainer.new()
	grid.name = "Grid"
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	studio_parts.add_child(grid)
	for spec: Array in Barn.PARTS:
		var b := _button(spec[1], "part:" + String(spec[0]), 18)
		b.toggle_mode = true
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(200, 46)
		grid.add_child(b)
		part_buttons[spec[0]] = b

	studio_bar = PanelContainer.new()
	root.add_child(studio_bar)
	var flow := GridContainer.new()
	flow.name = "Tools"
	flow.add_theme_constant_override("h_separation", 8)
	flow.add_theme_constant_override("v_separation", 8)
	studio_bar.add_child(flow)
	for spec: Array in [["Turntable", "turn", true], ["Explode", "explode", true], ["Wireframe", "wire", true],
			["Download .glb", "download", false], ["Play", "play", false], ["Back", "title", false]]:
		var b := _button(spec[0], spec[1], 20)
		b.toggle_mode = spec[2]
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(130, 54)
		flow.add_child(b)
		studio_toggles[spec[1]] = b


func _build_hud() -> void:
	root.add_child(hud)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	marks.mouse_filter = Control.MOUSE_FILTER_IGNORE
	marks.font = title_font
	hud.add_child(marks)
	marks.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var top := PanelContainer.new()
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(top)
	top.position = Vector2(16, 16)
	var col := VBoxContainer.new()
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top.add_child(col)
	watch_label = _label("", 24, GOLD, true)
	watch_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	col.add_child(watch_label)
	grain_bar = ProgressBar.new()
	grain_bar.custom_minimum_size = Vector2(300, 22)
	grain_bar.show_percentage = false
	grain_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_child(grain_bar)
	grain_label = _label("", 18)
	grain_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	col.add_child(grain_label)
	score_label = _label("", 18, Color(INK, 0.8))
	score_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	col.add_child(score_label)

	pause_button = _button("II", "pause", 26)
	pause_button.focus_mode = Control.FOCUS_NONE
	hud.add_child(pause_button)
	pause_button.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	pause_button.offset_left = -84
	pause_button.offset_right = -16
	pause_button.offset_top = 16
	pause_button.offset_bottom = 84

	clap_button = _button("", "clap", 22)
	clap_button.focus_mode = Control.FOCUS_NONE
	clap_button.action_mode = BaseButton.ACTION_MODE_BUTTON_PRESS
	for state: String in ["normal", "hover", "pressed", "disabled"]:
		var colour := Color("33251c") if state == "disabled" else (CLAY.lightened(0.12) if state == "hover" else CLAY)
		clap_button.add_theme_stylebox_override(state, _box(colour, 8, 75, GOLD if state != "disabled" else Color(GOLD, 0.25)))
	hud.add_child(clap_button)
	clap_button.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	clap_button.offset_left = -166
	clap_button.offset_right = -16
	clap_button.offset_top = -166
	clap_button.offset_bottom = -16

	banner = _label("", 40, INK, true)
	banner.add_theme_color_override("font_outline_color", PAPER)
	banner.add_theme_constant_override("outline_size", 12)
	banner.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hud.add_child(banner)
	banner.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	banner.offset_left = 24
	banner.offset_right = -24
	banner.offset_top = 170
	banner.offset_bottom = 280

	hint = _label("", 20, INK)
	hint.add_theme_color_override("font_outline_color", PAPER)
	hint.add_theme_constant_override("outline_size", 9)
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hud.add_child(hint)
	hint.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	hint.offset_left = 180
	hint.offset_right = -180
	hint.offset_top = -110
	hint.offset_bottom = -16
	hint.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM


func _build_card() -> void:
	overlay = ColorRect.new()
	overlay.color = Color(0.06, 0.03, 0.02, 0.5)
	root.add_child(overlay)
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var centre := CenterContainer.new()
	overlay.add_child(centre)
	centre.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var panel := PanelContainer.new()
	centre.add_child(panel)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 12)
	panel.add_child(col)
	card_title = _wrap("", 40, 420, GOLD)
	card_title.add_theme_font_override("font", title_font)
	col.add_child(card_title)
	card_body = _wrap("", 21, 420)
	col.add_child(card_body)
	card_primary = _button("", "card_a", 26)
	_primary(card_primary)
	col.add_child(card_primary)
	card_secondary = _button("", "card_b")
	col.add_child(card_secondary)
	card_tertiary = _button("", "card_c")
	col.add_child(card_tertiary)
	overlay.hide()


func card(title: String, body: String, a: String, b: String, c: String) -> void:
	card_title.text = title
	card_body.text = body
	card_primary.text = a
	card_secondary.text = b
	card_tertiary.text = c
	overlay.show()
	card_primary.grab_focus()


func show_screen(screen: String) -> void:
	overlay.hide()
	title_box.visible = screen == "title"
	studio_top.visible = screen == "studio"
	studio_bar.visible = screen == "studio"
	studio_parts.visible = screen == "studio"
	hud.visible = screen == "play"
	if screen == "title":
		play_button.grab_focus()
	else:
		var owner_control := get_viewport().gui_get_focus_owner()
		if owner_control:
			owner_control.release_focus()
	layout()


func say(text: String, seconds: float = 2.6) -> void:
	banner.text = text
	banner.modulate.a = 1.0
	if _banner_tween:
		_banner_tween.kill()
	_banner_tween = create_tween()
	_banner_tween.tween_interval(seconds)
	_banner_tween.tween_property(banner, "modulate:a", 0.0, 0.5)


## Places the panels for a wide window or a tall one.
func layout() -> void:
	var view := root.get_viewport_rect().size
	var tall := view.y > view.x
	var min_size := title_box.get_combined_minimum_size()
	title_box.size = min_size
	if tall:
		title_box.position = Vector2((view.x - min_size.x) * 0.5, view.y - min_size.y - 20)
	else:
		title_box.position = Vector2(maxf(view.x * 0.04, 20), (view.y - min_size.y) * 0.5)

	var grid: GridContainer = studio_parts.get_node("Grid")
	grid.columns = 3 if tall else 1
	for b: Button in part_buttons.values():
		b.custom_minimum_size = Vector2((view.x - 90) / 3.0 if tall else 200.0, 46)
		b.add_theme_font_size_override("font_size", 16 if tall else 18)
		b.clip_text = true
	studio_note.custom_minimum_size.x = view.x - 64 if tall else 300.0
	studio_top.size = Vector2.ZERO
	studio_top.position = Vector2(16, 16)
	var tools: GridContainer = studio_bar.get_node("Tools")
	tools.columns = 3 if tall else 6
	for b: Button in studio_toggles.values():
		b.custom_minimum_size.x = (view.x - 90) / 3.0 if tall else 130.0
	studio_bar.size = studio_bar.get_combined_minimum_size()
	studio_bar.position = Vector2((view.x - studio_bar.size.x) * 0.5, view.y - studio_bar.size.y - 16)
	studio_parts.size = studio_parts.get_combined_minimum_size()
	if tall:
		studio_parts.position = Vector2((view.x - studio_parts.size.x) * 0.5, studio_bar.position.y - studio_parts.size.y - 8)
	else:
		studio_parts.position = Vector2(view.x - studio_parts.size.x - 16, 16)

	hint.offset_left = 24 if tall else 190
	hint.offset_right = -24 if tall else -190
	hint.offset_top = -280 if tall else -110
	hint.offset_bottom = -185 if tall else -16
	banner.offset_top = 190 if tall else 130
	banner.offset_bottom = banner.offset_top + 110
