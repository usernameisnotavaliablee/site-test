#include "lens.hpp"

// 小景深微距镜头。相机看向正 Z，X 向右，Y 向下。场景尺寸单位为毫米。
const float focal = 2140;
struct Sample {
  V rgb;
  float alpha = 0;
  Sample operator+(Sample b) const { return {rgb + b.rgb, alpha + b.alpha}; }
  Sample operator-(Sample b) const { return {rgb - b.rgb, alpha - b.alpha}; }
  Sample operator*(float k) const { return {rgb * k, alpha * k}; }
};
struct Vertex {
  V p, col;
};
vector<float> depth;
vector<Sample> color;
vector<V> garden;
int lft, rgt, top, bot;
float timeAngle;
V world(float x, float y, float z) { return {(x - 960) * z / focal, (y - 540) * z / focal, z}; }
V project(V p) {
  return {(960 + p.x * focal / p.z) * scale, (540 + p.y * focal / p.z) * scale, p.z};
}
V rotate(V x, V y, float a) { return x * cosf(a) + y * sinf(a); }
void begin() {
  lft = W;
  top = H;
  rgt = 0;
  bot = 0;
}
void finish(float radius, float opacity) {
  if (lft >= rgt || top >= bot)
    return;
  int k = roundf(radius * scale * .85f);
  int x0 = max(0, lft - k * 4), y0 = max(0, top - k * 4);
  int w = min(W, rgt + k * 4) - x0, h = min(H, bot + k * 4) - y0;
  vector<Sample> crop(w * h);
  for (int j = 0; j < h; j++) {
    int first = (j + y0) * W + x0;
    copy_n(&color[first], w, crop.data() + j * w);
    fill_n(&depth[first], w, 1e6f);
    fill_n(&color[first], w, Sample{});
  }
  if (k)
    blur(crop, w, h, k, 3);
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++) {
      auto s = crop[j * w + i];
      V &old = frame[(j + y0) * W + x0 + i];
      old = old * (1 - sat(s.alpha) * opacity) + s.rgb * opacity;
    }
}
void tri(Vertex a, Vertex b, Vertex c) {
  V u = b.p - a.p, v = c.p - a.p;
  float det = u.x * v.y - u.y * v.x;
  if (fabsf(det) < .0001f)
    return;
  int left = max(0, int(min({a.p.x, b.p.x, c.p.x}))),
      right = min(W, int(max({a.p.x, b.p.x, c.p.x})) + 1);
  int start = max(0, int(min({a.p.y, b.p.y, c.p.y}))),
      end = min(H, int(max({a.p.y, b.p.y, c.p.y})) + 1);
  if (left >= right || start >= end)
    return;
  lft = min(lft, left);
  rgt = max(rgt, right);
  top = min(top, start);
  bot = max(bot, end);
  for (int y = start; y < end; y++)
    for (int x = left; x < right; x++) {
      float i = x + .5f - a.p.x, j = y + .5f - a.p.y;
      float m = (i * v.y - j * v.x) / det, n = (j * u.x - i * u.y) / det;
      if (m < -.00004f || n < -.00004f || m + n > 1.00004f)
        continue;
      float z = a.p.z + u.z * m + v.z * n;
      int id = y * W + x;
      if (z > depth[id])
        continue;
      depth[id] = z;
      color[id] = {a.col * (1 - m - n) + b.col * m + c.col * n, 1};
    }
}
void quad(Vertex a, Vertex b, Vertex c, Vertex d) {
  tri(a, b, c);
  tri(a, c, d);
}
void twig(V a, V b, float r1, float r2, V color) {
  V dir = unit(b - a), n = unit(cross(dir, {0, 0, 1}));
  V p = project(a), q = project(b);
  V u = n * (r1 * scale * focal / a.z), v = n * (r2 * scale * focal / b.z);
  quad({p - u, color * .22f}, {p + u * .56f, color}, {q + v * .56f, color}, {q - v, color * .22f});
  quad({p + u * .55f, color}, {p + u, color * 2.32f}, {q + v, color * 2.32f},
       {q + v * .55f, color});
}
void sphere(V center, float r, V col, float lit) {
  V p = project(center);
  float k = max(.54f, r * focal * scale / center.z);
  int left = max(0, int(p.x - k)), right = min(W, int(p.x + k) + 1);
  int start = max(0, int(p.y - k)), end = min(H, int(p.y + k) + 1);
  if (left >= right || start >= end)
    return;
  lft = min(left, lft);
  rgt = max(right, rgt);
  top = min(start, top);
  bot = max(end, bot);
  for (int y = start; y < end; y++)
    for (int x = left; x < right; x++) {
      float u = (x + .5f - p.x) / k, v = (y + .5f - p.y) / k, f = 1 - u * u - v * v;
      if (f <= 0)
        continue;
      float t = sqrtf(f), z = center.z - t * r;
      int id = y * W + x;
      if (z > depth[id])
        continue;
      depth[id] = z;
      float d = sat(.5f * u - .81f * v - t * .045f);
      color[id] = {col * (.26f + 1.18f * d + .35f * t) + V{165, 130, 72} * (lit * powf(d, 6)), 1};
    }
}
// 舌状花由曲面网格构成，横向瓦楞、分叉叶脉、瓣尖小缺刻随种子变化。
void petal(V root, V forward, V across, V normal, float rad, float seed, float curl, float wind,
           float light, V hue, bool near) {
  const int nx = near ? 92 : 21, ny = near ? 140 : 20;
  Vertex row[141];
  float bias = sinf(seed) * .26f;
  for (int i = 0; i <= nx; i++) {
    float u = i * 1.f / nx;
    float width = .39f * powf(max(.0001f, sinf(2.79f * powf(u, 1.42f))), .64f);
    float bend = curl * u * u + wind * u * u * u + .049f * sinf(u * 5 + seed) * u;
    Vertex last, prev;
    for (int j = 0; j <= ny; j++) {
      float v = 2.f * j / ny - 1.f;
      float fold = v * (12.8f + 2.8f * u) + seed;
      float vein = sin(fold * 1.64f + u) + .44f * sinf(fold * 3.2f) + .13f * sinf(fold * 9.f);
      float tip = (.135f * powf(fabsf(v), 3) + .04f * sq(sinf(v * 5.36f + bias)) +
                   .018f * sq(sinf(v * 13.3f + seed)));
      float dx = u - tip * sq(sq(u));
      float dy = width * v * (1 + .08f * sinf(13.f * u + 3 * v + seed)) + .17f * bias * u * u;
      float dz = bend + width * (.254f * v * v + .029f * vein + v * (bias + .26f * wind) * u);
      V P = root + (forward * dx + across * dy + normal * dz) * rad;
      float slope = .6f * v + .39f * cosf(1.64f * fold + u) + .27f * cosf(3.2f * fold) + bias * u;
      V N = unit(normal - forward * (2 * curl * u + 3 * wind * u * u) - across * slope);
      float sun = dot(N, {.527f, -.81f, .242f});
      float bright = .33f + .43f * fabsf(sun) + .22f * max(0.f, sun);
      float veins = .88f + .053f * vein + .052f * sinf(13 * fold) + .048f * sinf(67 * v + .16f * u);
      float transmission =
          .48f * step(.35f, 1.f, u) * step(-.72f, .45f, -forward.y + .42f * across.x + v * .3f);
      float hueShift = step(.15f, .92f, u);
      V c = mix(V{96, 20, 45}, hue, hueShift) * (.27f + .73f * step(.06f, .50f, u));
      float rim = step(.94f, 1.f, u) + .54f * step(.92f, 1.f, fabsf(v));
      float gloss = powf(sat(.54f * N.x - .62f * N.y - .55f * N.z), 14);
      c = c * ((bright + transmission) * veins) + V{76, 49, 44} * (rim * .81f + gloss * .6f) +
          V{82, 47, 40} * expf(-sq((u - .31f) / .125f));
      Vertex next = {project(P), c * light};
      if (i && j)
        quad(prev, row[j], next, last);
      if (i)
        prev = row[j];
      row[j] = last = next;
    }
  }
}
struct Flower {
  float x, y, z, r, lean;
  V face;
  float blur, exposure;
  int seed;
  bool bud;
};
vector<Flower> flowers;
float breeze(float x, float y, float a) {
  float p = a - x * .0026f - y * .0004f;
  return .51f * sinf(p) + .42f * sinf(2 * p + .42f) + .31f * sinf(4 * p + 1.2f) +
         .11f * sinf(7 * p);
}
void plant(const Flower &f) {
  Random r{uint32_t(f.seed * 1039)};
  float g = breeze(f.x, f.y, timeAngle);
  float wave = .14f * sinf(5 * timeAngle + f.seed);
  float dx = (g + wave) * (.075f * (1190 - f.y) + 15);
  V N = unit(f.face + V{g * .32f + wave, .16f * g, .2f * sinf(2 * timeAngle + f.seed)});
  V X = unit(cross({0, -1, 0}, N)), Y = cross(N, X);
  float size = f.z * f.r / focal;
  V root = world(f.x + dx, f.y + dx * (f.lean / 880.f) + .0011f * dx * dx, f.z);
  V foot = world(f.x - f.lean, 1260, f.z + .22f * size);
  bool sharp = f.blur < 3;
  begin();
  V prev = foot;
  for (int i = 1; i <= 52; i++) {
    float t = i / 52.f;
    V p = mix(foot, root, t);
    p.x += (.2f * sinf(f.seed) * size - dx * f.z / focal * .31f) * sinf(t * 3.14159f);
    p = p - N * (size * .18f * sinf(t * 3.14159f) * t);
    float d = max(.57f, size * .023f);
    twig(prev, p, d * (1.35f - .6f * t), d * (1.34f - .6f * t), V{48, 47, 25});
    if (i == 14 || i == 25) {
      for (int side = -1; side <= 1; side += 2) {
        V end = p + V{side * .38f + r.range(-.1f, .1f), -.59f, .24f} * size;
        twig(p, end, d * .48f, .04f, V{35, 41, 21});
        for (int j = 2; j < 7; j++) {
          V a = mix(p, end, j / 8.f);
          twig(a, a + V{(.31f * side * (j % 2)), r.range(-.25f, -.18f), .06f} * size, d * .34f,
               .012f, V{37, 44, 23});
        }
      }
    }
    prev = p;
  }
  sphere(root - N * (size * .053f), .105f * size, {73, 61, 24}, .12f);
  for (int i = 0; i < 10; i++) {
    V dir = rotate(X, Y, i * tau / 10);
    V a = root - N * (.087f * size), b = root + dir * (size * .16f) - N * (size * .06f);
    twig(a, b, .031f * size, .012f * size, V{57, 53, 23});
    twig(b, b + (dir - N * .87f) * (.11f * size), .012f * size, .002f * size, V{65, 59, 35});
  }
  if (!f.bud) {
    V blush = mix(V{186, 59, 111}, V{255, 189, 193}, r.range(.38f, .96f));
    for (int j = 0; j < 8; j++) {
      float a = (j + r.range(-.128f, .128f)) * tau / 8 + .31f * f.seed + wave;
      V F = rotate(X, Y, a), A = cross(N, F);
      float curl = r.range(-.18f, .41f) + .24f * sinf(2 * a);
      float air = (.16f * g - .07f * sinf(timeAngle * 8 + f.seed)) * dot(F, {1, 0, 0});
      petal(root + F * (.075f * size), F, A, N, size * r.range(.83f, 1.1f), j + 1.f * f.seed, curl,
            air, r.range(.7f, 1.03f), blush, sharp);
    }
  }
  // 金黄色管状小花沿黄金角排布，背光时能看见花丝。
  int count = sharp ? 329 : 65;
  for (int i = 0; i < count; i++) {
    float q = sqrtf((i + .5f) / count);
    V dir = rotate(X, Y, i * 2.399963f);
    float center = .122f * (1 - .65f * q * q);
    V base = root + (dir * (.135f * q) + N * center) * size;
    float h = (.026f + .055f * powf(q, 4)) * r.range(.75f, 1.33f);
    V tip = base + (N + dir * .55f) * (size * h);
    V tone = mix(V{93, 33, 12}, V{246, 153, 39}, q * q) * (r.range(.36f, 1.17f));
    twig(base, tip, size * .011f, size * .005f, tone);
    sphere(tip, size * .0105f, tone, 1);
  }
  finish(f.blur, f.exposure);
}
void prepare() {
  garden.resize(W * H);
  color.resize(W * H);
  depth.assign(W * H, 1e6f);
#pragma omp parallel for
  for (int j = 0; j < H; j++)
    for (int i = 0; i < W; i++) {
      float x = i / scale, y = j / scale;
      float glow = expf(-sq((x - 1120) / 1050) - sq(y / 950));
      float haze = fbm(x / 430, y / 420, 33, 5, .55f);
      garden[j * W + i] = V{16, 8, 13} + V{36, 16, 16} * (glow * .65f + .24f * haze);
    }
  Random r{52};
  for (int i = 0; i < 17; i++) {
    float x = r.range(-200, 2060);
    float y = r.range(725, 1240);
    flowers.push_back({x,
                       y,
                       r.range(530, 850),
                       r.range(100, 213),
                       r.range(-500, 500),
                       {r.range(-1, 1), -1, r.range(-1, .4f)},
                       r.range(17, 46),
                       r.range(.18f, .45f),
                       i + 52,
                       false});
  }
  flowers.insert(flowers.end(),
                 {{95, 105, 541, 266, 490, {.8f, -.9f, -.67f}, 21, .62f, 7, false},
                  {1604, 886, 472, 116, -253, {-.6f, -1, -.42f}, 15, .6f, 89, false},
                  {205, 411, 361, 133, 180, {.6f, -.7f, -.73f}, 6, .67f, 24, true},
                  {576, 911, 341, 97, 535, {.5f, -.62f, -.57f}, 4, .59f, 1, true},
                  {204, 705, 308, 139, 158, {.32f, -.87f, -.57f}, 1.3f, .81f, 51, true},
                  {438, 666, 300, 278, 469, {.58f, -.76f, -.387f}, .28f, .93f, 3, false},
                  {1870, 283, 221, 410, -290, {-.8f, -.67f, -.85f}, 15, 1.f, 84, false},
                  {65, 1076, 194, 300, -152, {-.36f, -.86f, -.28f}, 26, .41f, 136, false}});
  sort(flowers.begin(), flowers.end(), [](Flower a, Flower b) { return a.z > b.z; });
}
void drifting(int i) {
  Random r{uint32_t(1381 * i + 87)};
  float u = fract(timeAngle / tau + r());
  float z = r.range(172, 480);
  float a = u * tau + r() * tau;
  float x = -300 + 2550 * u + 88 * sinf(3 * a) + 120 * sinf(a);
  float y = -360 + 1780 * r() + u * 570 + 76 * cosf(a * 4);
  V N = unit({sinf(6 * a), -.38f + .9f * cosf(3 * a), .88f * cosf(6 * a)});
  V X = unit(cross(N, {0, 1, 0})), Y = cross(N, X);
  V dir = rotate(X, Y, 3 * a);
  float radius = r.range(2.7f, 11.4f);
  begin();
  petal(world(x, y, z), dir, cross(N, dir), N, radius, i * 52, .09f + .36f * sinf(a), .16f, .96f,
        {245, 152, 178}, false);
  finish(.04f * fabsf(z - 300), .79f);
}
void draw(float phase) {
  timeAngle = phase * tau;
  frame = garden;
  for (auto &flower : flowers)
    plant(flower);
  for (int i = 0; i < 28; i++)
    drifting(i);
  halo(.148f);
  // 逆光中的花粉颗粒和镜头边缘衰减。
  for (int i = 0; i < 96; i++) {
    Random r{uint32_t(513 * i + 35)};
    float u = fract(phase + r()), a = tau * u;
    V p = project(
        world(-120 + 2160 * u + 52 * cosf(a * 4), -70 + 1160 * r() + 89 * sinf(a * 3), 290));
    float w = scale * r.range(1, 5), value = sq(r()) * (.55f + .45f * cosf(a * 5));
    for (int y = max(0, int(p.y - w)); y < min(H, int(p.y + w + 1)); y++)
      for (int x = max(0, int(p.x - w)); x < min(W, int(p.x + w + 1)); x++)
        frame[y * W + x] +=
            V{181, 126, 74} * (value * sat(1 - (sq(y - p.y) + sq(x - p.x)) / (w * w)));
  }
  for (int j = 0; j < H; j++)
    for (int i = 0; i < W; i++) {
      V &c = frame[j * W + i];
      float d = 1 - .24f * sq(2.f * i / W - 1) - .29f * sq(2.f * j / H - 1);
      c = c * d + V{8, 4, 6};
    }
}
