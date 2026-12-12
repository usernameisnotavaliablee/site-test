#include "frame.hpp"

// 横向周期边界。两层云在不同高度随风平流，内部剪切和上升气流改变云的厚度。
struct Cloud {
  int w, h;
  vector<float> map;
  void build(int width, int height, int seed, float sy) {
    w = width;
    h = height;
    map.resize(w * h);
#pragma omp parallel for
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        float u = x * 1.f / w, v = y / sy;
        float a = fbm(u * 3, v * .56f, seed, 6, .56f, 3);
        float b = fbm(u * 5, v * .82f, seed + 6, 5, .52f, 5);
        float c = fbm(u * 4 + .63f * a, v + .77f * b + .53f * a, seed + 14, 8, .58f, 4);
        map[y * w + x] = c * .64f + a * .37f + .14f * b;
      }
  }
  float sample(float x, float y) const {
    int i = int(floorf(x)), j = int(y);
    float a = x - i, b = y - j;
    i = (i + w * 10) % w;
    int r = i + 1 == w ? 0 : i + 1;
    const float *p = map.data() + clamp(j, 0, h - 2) * w;
    return mix(mix(p[i], p[r], a), mix(p[w + i], p[w + r], a), b);
  }
} highCloud, frontCloud, fog;
const float sunX = 1445, sunY = 287;
const int layers = 8;
struct Place {
  V base;
  float glare, disc, edge, shade;
  int layer;
};
vector<Place> geo;
float ridge(int l, float x) {
  static const float height[] = {437, 452, 503, 575, 658, 735, 832, 987};
  float u = x * .001f;
  float v = height[l] + (38 + 14 * l) * sinf(u * 4.5f + 1.78f * l);
  v += (56 + 9 * l) * fbm(u * 3, 3.1f * l + 1.53f, l * 17 + 3, 10, .59f);
  if (l >= 5)
    v += 102.f * sinf(u * 2.f) - 57;
  return v;
}
void prepare() {
  highCloud.build(1140, 1000, 121, 76);
  frontCloud.build(1690, 1080, 563, 145);
  fog.build(1060, 1000, 75, 118);
  vector<array<float, layers>> level(W);
  for (int i = 0; i < W; i++) {
    for (int l = 0; l < layers; l++) {
      float x = i / scale;
      float pine =
          l < 3 ? 0
                : powf(l * .58f, 1.95f) * (.2f + rnd(899 * l + i) * .7f + noise(x / (l + 1), l, 3));
      level[i][l] = ridge(l, x) - pine;
    }
  }
  geo.resize(W * H);
#pragma omp parallel for
  for (int j = 0; j < H; j++)
    for (int i = 0; i < W; i++) {
      float x = i / scale, y = j / scale;
      auto &p = geo[j * W + i];
      float dist = sqrtf(sq(x - sunX) + sq(y - sunY));
      p.glare = expf(-dist / 385);
      p.disc = step(70, 68, dist);
      p.edge = expf(-fabsf(dist - 68) / 42);
      p.layer = -1;
      for (int k = 0; k < layers; k++)
        if (y > level[i][k])
          p.layer = k;
      if (p.layer < 0) {
        float red = step(-155, 448, y);
        p.base = mix(V{27, 13, 34}, V{244, 76, 23}, red);
        p.base += V{165, 101, 33} * p.glare + V{45, 32, 14} * p.edge;
        p.shade = fbm(x / 532, y / 65, 118, 6, .61f);
      } else {
        int l = p.layer;
        float depth = 1.f - l / 7.f;
        float rock = fbm(x * .02f + (y - level[i][l]) * .01f, y * .006f, 39 * l, 6, .6f);
        float sun = expf(-fabsf(x - sunX) * .002f);
        float dust = sq(depth) * (.88f + sun * .48f);
        p.base = V{10, 8, 15} + V{147, 50, 39} * dust + V{8, 5, 6} * (rock * depth);
        p.shade = step(-7, 140, y - level[i][l]) * (.33f + depth * .78f);
      }
    }
}
// 按从远到近的次序计算散射和透过率，太阳与光晕一起被云遮挡。
// 沿太阳到山谷的方向采样遮光量，多个高度的云隙产生半影。
float through(float slope, float phase) {
  float sum = 0, a = phase * tau;
  for (int k = 0; k < 9; k++) {
    float y = sunY + 8 * k;
    float x = sunX + slope * 8 * k;
    float r = step(0, 495, y), s = (x - sunX) * .001f;
    float u = x * (.52f + r * .19f) - 1140 * phase + 32 * sinf(a + y * .018f) +
              21 * sinf(2 * a + y * .006f);
    float v = 128 + y * .84f + 18 * sinf(a + 3 * s) + 16 * s;
    float q = highCloud.sample(u, v);
    float va = 80 + y * 1.13f + 43 * s + 18 * sinf(3 * s + a) + 64 * q;
    float ua = x * .72f - 1690 * phase + 27 * sinf(y * .027f + 2 * a) + 53 * q;
    float n = frontCloud.sample(ua, va);
    float core = frontCloud.sample(ua - 63, va - 19 + 14 * cosf(a + s));
    float depth = n + .32f * core + .34f * q + .44f - .74f * r + .09f * sinf(.028f * y + .8f * s);
    sum += step(.35f, -.11f, depth);
  }
  return sum / 9;
}
void draw(float phase) {
  float a = phase * tau;
  float trans[2048];
  for (int i = 0; i < 2048; i++)
    trans[i] = through((i - 1536) / 96.f, phase);
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < H; j++) {
    float y = j / scale, r = step(0, 495, y);
    float shear = 32 * sinf(a + y * .018f) + 21 * sinf(2 * a + y * .006f);
    for (int i = 0; i < W; i++) {
      float x = i / scale;
      const Place &p = geo[j * W + i];
      V col = p.base;
      if (p.layer < 0) {
        float s = (x - sunX) * .001f;
        float u = x * (.52f + r * .19f) - 1140 * phase + shear;
        float v = 128 + y * .84f + 18 * sinf(a + 3 * s) + 16 * s + 7 * p.shade;
        float q = highCloud.sample(u, v);
        float d = highCloud.sample(u + 6, v + 4);
        float line = step(-.41f, .39f, q + .12f * p.shade);
        col += V{52, 26, 12} * (.35f - line);
        col += V{74, 43, 26} * (q - d) * (.4f + p.glare);
        col = mix(col, V{306, 241, 145}, p.disc);
        float va = 80 + y * 1.13f + 43 * s + 18 * sinf(3 * s + a) + 64 * q;
        float ua = x * .72f - 1690 * phase + 27 * sinf(y * .027f + 2 * a) + 53 * q;
        float n = frontCloud.sample(ua, va);
        float core = frontCloud.sample(ua - 63, va - 19 + 14 * cosf(a + s));
        float depth =
            n + .32f * core + .34f * q + .44f - .74f * r + .09f * sinf(.028f * y + .8f * s);
        float thick = step(-.19f, .56f, depth);
        float edge = frontCloud.sample(ua - 7 * s, va + 6);
        float light = (n - edge) * .7f + .49f - core * .6f;
        V clouds =
            V{33, 16, 34} + V{91, 24, 8} * (light * .78f + r * .51f) + V{164, 54, 19} * p.glare;
        clouds += V{146, 62, 14} * (step(.56f, -.03f, depth) * (.27f + p.glare));
        col = mix(col, clouds, .94f * thick);
        col += V{30, 9, 0} * p.glare + V{18, 12, 5} * p.edge;
        col += V{34, 18, 6} * (.66f - line) * (.6f + r);
      } else {
        int k = p.layer;
        float f = fog.sample(.53f * x + 1060 * phase + k * 170,
                             y * .85f + 14 * sinf(a + x * .003f) + k * 35);
        float g = fog.sample(x * 1.18f + 1060 * phase + 442,
                             y * 1.4f + 21 * sinf(x * .007f + 2 * a) + 15);
        float opacity = step(-.5f, .72f, f + .43f * g) * p.shade;
        float slope = (x - sunX) / max(32.f, y - sunY);
        float t = clamp(1536 + 96 * slope, 0.f, 2046.f);
        float light = mix(trans[int(t)], trans[int(t) + 1], fract(t));
        float shaft = (light - .5f) * p.glare * (1.5f - .12f * k);
        col = col * (.85f + .22f * light) + V{65, 30, 10} * shaft;
        col += V{74, 29, 15} * (opacity * (.4f + .88f * light) + .13f * p.shade);
        col += V{102, 34, 9} * (p.glare * (.87f + .47f * f));
      }
      float border = 1 - .24f * sq((x - 960) / 960) - .15f * sq((y - 540) / 540);
      frame[j * W + i] = col * border;
    }
  }
}
