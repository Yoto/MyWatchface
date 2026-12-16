#include <pebble.h>

// ---------------------------------------------------------------------------
// Stencil JP - Pebble Time 2 (emery, 200 x 228 px) 用ウォッチフェイス
//
// 初代 Pebble 向けに作成した文字盤の移植版。
//   1段目: 月 (左) / 日 (中央) / 曜日 (右)
//   2段目: 時刻 (HHMM, コロンなし・大)
//   3段目: 和暦 (左) / 西暦 (右)
// 文字は Big Shoulders Stencil Display Black で描画する。
// ---------------------------------------------------------------------------

// レイアウト定数 (emery: 200 x 228)
// フォントの UPM=2000、ascender=1971、cap height=1600。
// 86px で最大数字送り幅は約46px。47pxの4セルに収める。
// 日付と年も、各行の最長文字列が収まるサイズを選ぶ。
#define ROW_DATE_Y     5
#define ROW_DATE_H     52
#define ROW_TIME_Y     61
#define ROW_TIME_H     110
#define ROW_ERA_Y      167
#define ROW_ERA_H      61
#define SIDE_MARGIN    6
#define ERA_SPLIT_X    92
#define DIGIT_COUNT    4

static Window    *s_window;
static GFont      s_font_big;    // 時刻用 Big Shoulders Stencil 86px
static GFont      s_font_med;    // 和暦西暦用 Big Shoulders Stencil 44px
static GFont      s_font_small;  // 月日曜日用 Big Shoulders Stencil 38px
static TextLayer *s_month_layer;
static TextLayer *s_day_layer;
static TextLayer *s_weekday_layer;
static TextLayer *s_time_digits[DIGIT_COUNT];
static char s_time_digit_text[DIGIT_COUNT][2];
static TextLayer *s_era_layer;
static TextLayer *s_year_digits[DIGIT_COUNT];
static char s_year_digit_text[DIGIT_COUNT][2];

// ---------------------------------------------------------------------------
// 和暦計算 (令和 / 平成 / 昭和 / 大正)
// ---------------------------------------------------------------------------
static void get_wareki(const struct tm *t, char *buf, size_t n) {
    int y = t->tm_year + 1900;
    int m = t->tm_mon + 1;
    int d = t->tm_mday;
    const char *era;
    int ey;

    if (y > 2019 || (y == 2019 && m >= 5)) {
        era = "R";  ey = y - 2018;
    } else if (y > 1989 || (y == 1989 && (m > 1 || d >= 8))) {
        era = "H";  ey = y - 1988;
    } else if (y > 1926 || (y == 1926 && m == 12 && d >= 25)) {
        era = "S";  ey = y - 1925;
    } else {
        era = "T";  ey = y - 1911;
    }
    snprintf(buf, n, "%s%d", era, ey);
}

// ---------------------------------------------------------------------------
// 画面更新
// ---------------------------------------------------------------------------
// TextLayer は文字列をコピーしないため、各桁のバッファは static で保持する。
static void set_digits(TextLayer *layers[DIGIT_COUNT],
                       char buffers[DIGIT_COUNT][2], const char *value) {
    for (int i = 0; i < DIGIT_COUNT; ++i) {
        buffers[i][0] = value[i];
        buffers[i][1] = '\0';
        text_layer_set_text(layers[i], buffers[i]);
    }
}
static void update_display(struct tm *t) {
    static char s_time[6];
    strftime(s_time, sizeof(s_time),
             clock_is_24h_style() ? "%H%M" : "%I%M", t);
    set_digits(s_time_digits, s_time_digit_text, s_time);

    static char s_month[4];
    strftime(s_month, sizeof(s_month), "%b", t);
    for (int i = 0; s_month[i]; i++) {
        if (s_month[i] >= 'a' && s_month[i] <= 'z') s_month[i] -= 'a' - 'A';
    }
    text_layer_set_text(s_month_layer, s_month);

    static char s_day[3];
    snprintf(s_day, sizeof(s_day), "%d", t->tm_mday);
    text_layer_set_text(s_day_layer, s_day);

    static char s_weekday[4];
    strftime(s_weekday, sizeof(s_weekday), "%a", t);
    for (int i = 0; s_weekday[i]; i++) {
        if (s_weekday[i] >= 'a' && s_weekday[i] <= 'z') s_weekday[i] -= 'a' - 'A';
    }
    text_layer_set_text(s_weekday_layer, s_weekday);

    static char s_era[8];
    get_wareki(t, s_era, sizeof(s_era));
    text_layer_set_text(s_era_layer, s_era);

    static char s_year[6];
    snprintf(s_year, sizeof(s_year), "%04d", (t->tm_year + 1900) % 10000);
    set_digits(s_year_digits, s_year_digit_text, s_year);
}

static void tick_handler(struct tm *tick_time, TimeUnits changed) {
    update_display(tick_time);
}

// ---------------------------------------------------------------------------
// ウィンドウ
// ---------------------------------------------------------------------------
static TextLayer *make_text_layer(Layer *root, GRect frame, GFont font,
                                  GTextAlignment align) {
    TextLayer *layer = text_layer_create(frame);
    text_layer_set_background_color(layer, GColorClear);
    text_layer_set_text_color(layer, GColorWhite);
    text_layer_set_font(layer, font);
    text_layer_set_text_alignment(layer, align);
    layer_add_child(root, text_layer_get_layer(layer));
    return layer;
}

// 全桁を固定幅のセルに中央揃え。整数除算の端数はセル境界で吸収する。
static void make_digit_layers(Layer *root, GRect frame, GFont font,
                              TextLayer *layers[DIGIT_COUNT]) {
    for (int i = 0; i < DIGIT_COUNT; ++i) {
        int left = frame.origin.x + frame.size.w * i / DIGIT_COUNT;
        int right = frame.origin.x + frame.size.w * (i + 1) / DIGIT_COUNT;
        layers[i] = make_text_layer(root,
            GRect(left, frame.origin.y, right - left, frame.size.h),
            font, GTextAlignmentCenter);
    }
}

static void window_load(Window *window) {
    Layer *root = window_get_root_layer(window);
    GRect bounds = layer_get_bounds(root);
    const int w = bounds.size.w;

    window_set_background_color(window, GColorBlack);

    s_font_big = fonts_load_custom_font(
        resource_get_handle(RESOURCE_ID_FONT_BIG_SHOULDERS_86));
    s_font_med = fonts_load_custom_font(
        resource_get_handle(RESOURCE_ID_FONT_BIG_SHOULDERS_44));
    s_font_small = fonts_load_custom_font(
        resource_get_handle(RESOURCE_ID_FONT_BIG_SHOULDERS_38));

    // 1段目: 月 (左) / 日 (中央) / 曜日 (右)
    s_month_layer = make_text_layer(root,
        GRect(SIDE_MARGIN, ROW_DATE_Y, w - SIDE_MARGIN * 2, ROW_DATE_H),
        s_font_small, GTextAlignmentLeft);
    s_day_layer = make_text_layer(root,
        GRect(SIDE_MARGIN, ROW_DATE_Y, w - SIDE_MARGIN * 2, ROW_DATE_H),
        s_font_small, GTextAlignmentCenter);
    s_weekday_layer = make_text_layer(root,
        GRect(SIDE_MARGIN, ROW_DATE_Y, w - SIDE_MARGIN * 2, ROW_DATE_H),
        s_font_small, GTextAlignmentRight);

    // 2段目: 時刻 (コロンなし)
    make_digit_layers(root,
        GRect(SIDE_MARGIN, ROW_TIME_Y, w - 2 * SIDE_MARGIN, ROW_TIME_H),
        s_font_big, s_time_digits);

    // 3段目: 和暦 (左) / 西暦 (右)
    s_era_layer = make_text_layer(root,
        GRect(SIDE_MARGIN, ROW_ERA_Y, ERA_SPLIT_X - SIDE_MARGIN, ROW_ERA_H),
        s_font_med, GTextAlignmentLeft);
    make_digit_layers(root,
        GRect(ERA_SPLIT_X, ROW_ERA_Y, w - ERA_SPLIT_X - SIDE_MARGIN, ROW_ERA_H),
        s_font_med, s_year_digits);

    time_t now = time(NULL);
    update_display(localtime(&now));
}

static void window_unload(Window *window) {
    text_layer_destroy(s_month_layer);
    text_layer_destroy(s_day_layer);
    text_layer_destroy(s_weekday_layer);
    text_layer_destroy(s_era_layer);
    for (int i = 0; i < DIGIT_COUNT; ++i) {
        text_layer_destroy(s_time_digits[i]);
        text_layer_destroy(s_year_digits[i]);
    }
    fonts_unload_custom_font(s_font_big);
    fonts_unload_custom_font(s_font_med);
    fonts_unload_custom_font(s_font_small);
}

static void init(void) {
    s_window = window_create();
    window_set_window_handlers(s_window, (WindowHandlers){
        .load   = window_load,
        .unload = window_unload,
    });
    window_stack_push(s_window, true);

    tick_timer_service_subscribe(MINUTE_UNIT, tick_handler);
}

static void deinit(void) {
    tick_timer_service_unsubscribe();
    window_destroy(s_window);
}

int main(void) {
    init();
    app_event_loop();
    deinit();
}
