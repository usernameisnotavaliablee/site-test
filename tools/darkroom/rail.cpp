#include "lens.hpp"

// 米制坐标。列车以 93.6 km/h 沿 X 轴行驶，镜头垂直于轨道。
// 相机高 38 m，视场角 57°，相邻十秒由桥墩遮挡衔接。
constexpr float focal = 1760, eye = 38, horizon = 657, length = 260;
float camera, clockS;
float sx(float x, float z) { return 960 + (x - camera) * focal / z; }
float sy(float y, float z) { return horizon + (eye - y) * focal / z; }
V amber{250, 161, 80}, gold{255, 221, 156}, ice{156, 220, 224}, jade{85, 255, 174},
    signal{255, 32, 4};
V skyGlow{57, 78, 73};
vector<V> sky, layer;
int top, bottom;
void clearLayer() {
  top = H;
  bottom = 0;
}
void rect(float l, float y, float r, float b, V c) {
  int left = max(0, int(l * scale)), right = min(W, int(r * scale + .65f));
  if (right <= left)
    return;
  int j = max(0, int(y * scale)), end = min(H, int(b * scale + .65f));
  if (j >= end)
    return;
  top = min(top, j);
  bottom = max(bottom, end);
  for (; j < end; j++)
    fill(layer.begin() + W * j + left, layer.begin() + W * j + right, c);
}
void segment(float x1, float y1, float x2, float y2, float width, V c) {
  float dx = x2 - x1, dy = y2 - y1;
  if (fabsf(dx) > fabsf(dy)) {
    if (x2 < x1) {
      swap(x1, x2);
      swap(y1, y2);
    }
    for (int x = max(0, int(x1 * scale)); x < min(W, int(x2 * scale) + 1); x++) {
      float y = y1 + (x / scale - x1) * dy / dx;
      rect(x / scale, y - width * .5f, (x + .72f) / scale, y + width * .5f, c);
    }
  } else if (fabsf(dy) > .01f) {
    if (y2 < y1) {
      swap(y1, y2);
      swap(x1, x2);
    }
    for (int y = max(0, int(y1 * scale)); y < min(H, int(y2 * scale) + 1); y++) {
      float x = x1 + (y / scale - y1) * dx / dy;
      rect(x - width * .5f, y / scale, x + width * .5f, (y + .72f) / scale, c);
    }
  }
}
// 同一深度的曝光距离由焦距和快门决定，积累光能后再遮挡远景。
void expose(float z) {
  int radius = int(.5f * scale * focal * (26 / 34.f) / z);
#pragma omp parallel for
  for (int j = top; j < bottom; j++) {
    V *p = layer.data() + j * W, *q = frame.data() + j * W;
    if (radius == 0) {
      for (int x = 0; x < W; x++)
        if (p[x].x > 0)
          q[x] = p[x];
    } else {
      V sum;
      int n = 0;
      for (int k = -radius; k <= radius; k++) {
        V col = p[max(0, k)];
        sum += col;
        n += col.x > 0;
      }
      float w = 1.f / (radius * 2 + 1);
      for (int i = 0; i < W; i++) {
        q[i] = sum * w + q[i] * (1 - n * w);
        V a = p[max(i - radius, 0)], b = p[min(W - 1, i + radius + 1)];
        n += (b.x > 0) - (a.x > 0);
        sum += b - a;
      }
    }
    fill(p, p + W, V{});
  }
  clearLayer();
}
void beacon(float x, float y, float seed, float size) {
  float f = .35f + 4 * powf(max(0.f, cosf(clockS * 3.14159f + seed)), 14.f);
  rect(x - size, y - size * .73f, x + size, y + size * .73f, signal * f);
}
void tower() {
  float x = sx(640, 1930), y = sy(0, 1930);
  float tip = y - 550;
  for (int i = 0; i < 415; i++) {
    float v = i / 415.f;
    float half = 31 * sq(1 - v) + 5;
    float w = i > 315 ? 1.2f : 3;
    float value = .21f + .8f * v;
    for (int d = -1; d <= 1; d += 2) {
      float a = x + half * d;
      rect(a - w, y - i, a + w, y - i + 1, ice * (value * .83f));
      float t = fract(i / (14.f - 4 * v));
      float h = mix(a, x, t);
      rect(h - .62f, y - i, h + .62f, y - i + 1, gold * (value * .66f));
      rect(x - half * .5f * d - .7f, y - i, x - half * .5f * d + .7f, y - i + 1, amber * value);
    }
    if (i % 12 == 0)
      rect(x - half, y - i, x + half, y - i + .6f, ice * value);
  }
  rect(x - 2, tip + 25, x + 2, y - 400, ice * .85f);
  rect(x - .67f, tip, x + .67f, tip + 53, gold);
  for (int a : {312, 390}) {
    float w = a == 312 ? 21 : 13;
    rect(x - w, y - a, x + w, y - a + 12, V{15, 21, 27});
    for (int k = 0; k < 11; k++)
      rect(x - w + k * w * .18f, y - a + 2, x - w + k * w * .18f + 1.3f, y - a + 8, gold * .8f);
    rect(x - w - 1, y - a, x + w + 1, y - a + 1.3f, ice * 1.65f);
    rect(x - w + 1, y - a + 11, x + w - 1, y - a + 13, gold * 1.5f);
    beacon(x - w, y - a, 1, 1.6f);
    beacon(x + w, y - a, 1, 1.6f);
  }
  for (int k = 0; k < 11; k++)
    rect(x - 2, tip + 20 + 10 * k, x + 2, tip + 22 + 10 * k, k % 2 ? gold : signal);
  beacon(x, tip, 2, 2);
}
void building(float center, float z, float w, float height, uint32_t seed) {
  float left = sx(center - w / 2, z), right = sx(center + w / 2, z);
  if (right < -90 || left > 2010)
    return;
  Random rand{seed};
  float h = sy(height, z), b = sy(-3, z), k = focal / z;
  float haze = 1 - expf(-z / 2100);
  V city = mix(V{7, 14, 17} * rand.range(.46f, 1.5f), skyGlow, haze * .8f);
  V face = city * (rand.range(.7f, 1.f));
  V tint = rand() < .56f ? gold : ice;
  if (rand() < .13f)
    tint = amber;
  if (rand() < .09f)
    tint = jade;
  int floors = int(height / rand.range(3.1f, 4.2f)),
      columns = max(2, int(w / rand.range(2.8f, 5.4f)));
  float floorHeight = (b - h) / floors, unit = (right - left) / columns;
  float occupancy = rand.range(.07f, .45f);
  float ratioX = rand.range(.36f, .82f), ratioY = rand.range(.22f, .52f);
  // 屋顶天线、设备层和侧墙透视。
  float depth = z + .86f * w, back;
  if (left < 960)
    back = sx(center + w / 2, depth);
  else
    back = sx(center - w / 2, depth);
  float edge = left < 960 ? right : left;
  for (int row = 0; row < floors; row++) {
    float y = h + row * floorHeight, y2 = mix(horizon, y, z / depth);
    float a = min(edge, back), c = max(edge, back);
    rect(a, y, c, y + floorHeight + .3f, face * .69f);
    if (rnd(seed + row * 7) < .18f)
      segment(edge, y, back, y2, .24f * floorHeight, tint * rand.range(.1f, .35f));
  }
  rect(left, h, right, b, face);
  rect(left, h, right, h + 1.6f * k, face * 1.43f);
  rect(left + .14f * w * k, h - 3 * k, right - .29f * w * k, h, face * .86f);
  if (rand() < .54f) {
    float offset = mix(left, right, rand());
    float top = h - k * rand.range(3, 17);
    rect(offset - .4f * k, top, offset + .4f * k, h, face);
    if (height > 81)
      beacon(offset, top, rand() * 6, 1.05f);
  }
  if (height > 109 && rand() < .6f) {
    beacon(left + 2, h, clockS * .11f, 1.3f);
    beacon(right - 2, h, clockS * .11f, 1.3f);
  }
  if (rand() < .09f)
    rect(left, h + 1.8f * k, right, h + 2.2f * k, tint * .85f);
  for (int row = 0; row < floors; row++) {
    float y = h + (row + .23f) * floorHeight;
    if (y < 0 || y > 1080)
      continue;
    bool hall = rand() < .075f;
    if (z < 550)
      rect(left, y - .28f * floorHeight, right, y - .19f * floorHeight, face * 1.38f);
    float power = rand.range(.25f, 1) * (1 - .55f * haze);
    for (int c = 0; c < columns; c++) {
      float x = left + unit * (c + .17f);
      if (!hall && rand() > occupancy)
        continue;
      V light = rand() < .16f ? ice : tint;
      float value = power * sq(rand.range(.32f, 1.25f)) * (hall ? 1.4f : 1);
      rect(x, y, x + unit * ratioX, y + floorHeight * ratioY, face + light * value);
      if (unit > 12)
        rect(x + unit * .27f, y, x + unit * .298f, y + floorHeight * ratioY, face * .73f);
    }
  }
}
void district(float z, float height, float maxWidth, int seed) {
  Random r{uint32_t(seed)};
  for (float x = -z * .73f; x < z * .7f + length;) {
    float w = r.range(.24f, 1.f) * maxWidth;
    float h = height * (.27f + .73f * sq(r()));
    if (z < 600)
      h *= .85f;
    if (fabsf((x - 130) * focal / z - 480) < 130)
      h = min(h, 52.f);
    building(x + w * .5f, z, w, h, 12345 + seed * 799 + r.n * 10007u);
    x += w + r.range(.5f, 6.f);
  }
  expose(z);
}
void viaduct(float z, float y, int seed, float lamp) {
  V black{5, 11, 12};
  float a = sy(y, z), k = focal / z;
  rect(-5, a, 1924, a + .73f * k, black);
  rect(-5, a + .04f * k, 1924, a + .07f * k, V{45, 52, 43});
  rect(-5, a - .68f * k, 1924, a - .64f * k, V{8, 20, 18});
  rect(-5, a - .4f * k, 1924, a - .36f * k, V{13, 24, 21});
  for (int n = -110; n <= 240; n++) {
    float x = sx(n * 2.1f, z);
    if (x < -70 || x > 2000)
      continue;
    rect(x, a - .68f * k, x + .071f * k, a, black);
    if (n % 5 == 0)
      rect(x, a, x + .61f * k, 1180, black);
    if (n % 4 == 0) {
      V bulb = rnd(n + seed) < .68f ? jade : gold;
      float w = .25f + .45f * rnd(n * 31 + seed);
      rect(x - w * k, a + .19f * k, x + w * k, a + .25f * k, bulb * lamp);
      rect(x - w * k, a + .29f * k, x + w * k, a + .32f * k, bulb * (lamp * .21f));
    }
  }
  expose(z);
}
void prepare() {
  sky.resize(W * H);
  layer.resize(W * H);
  clearLayer();
#pragma omp parallel for
  for (int j = 0; j < H; j++)
    for (int i = 0; i < W; i++) {
      float x = i / scale, y = j / scale;
      float d = expf(-sq((y - 654) / 282));
      float nebula = fbm(x * .002f, y * .006f, 23, 7, .56f);
      V c = mix(V{4, 13, 15}, skyGlow, d * .79f + .09f * nebula);
      c += V{64, 26, 9} * (expf(-sq((x - 1410) / 320)) * d * .51f);
      c += V{17, 32, 14} * (expf(-sq((x - 263) / 438)) * d);
      sky[j * W + i] = c;
    }
}
void draw(float phase) {
  // 接缝置于桥墩从镜头前掠过的瞬间。
  clockS = fract(phase + .34f) * 10;
  camera = clockS * 26;
  frame = sky;
  district(4100, 363, 65, 432);
  district(2600, 317, 68, 357);
  tower();
  expose(1930);
  district(1750, 166, 55, 98);
  district(1160, 223, 51, 545);
  district(858, 149, 48, 79);
  district(660, 107, 42, 278);
  district(470, 81, 42, 119);
  district(355, 59, 42, 138);
  district(201, 52, 30, 437);
  district(115, 41, 27, 12);
  district(68, 34, 20, 135);
  // 双向车流的头灯和尾灯。
  for (int i = 0; i < 82; i++) {
    float z = 51 + i % 3 * 4, y = sy(32.2f, z), dir = i % 2 ? 1 : -1;
    float x = sx(-70 + fmodf(520 * rnd(37 * i) + dir * clockS * 19 + 520, 520.f), z);
    rect(x, y - 2, x + (dir > 0 ? 8 : 31), y + 2, dir > 0 ? gold * 1.8f : signal * 1.8f);
  }
  expose(55);
  viaduct(51, 32, 7, .4f);
  viaduct(26, 33.63f, 43, 2.25f);
  // 轨旁的杆件、悬挂电缆与站台灯。
  for (int i = -4; i < 25; i++) {
    float x = sx(i * 14 + 3, 13);
    if (x < -250 || x > 2150)
      continue;
    rect(x - 10, -10, x + 14, 1150, V{6, 14, 14});
    rect(x - 11, -10, x - 7, 1150, V{53, 68, 49});
    rect(x - 42, 41, x + 46, 356, V{11, 24, 22});
    rect(x - 39, 55, x + 39, 73, gold * .78f);
    rect(x - 39, 96, x + 39, 102, jade * .54f);
    rect(x - 18, 615, x + 29, 647, V{94, 96, 67});
  }
  expose(13);
  viaduct(8, 36.07f, 61, 3);
  // 钢梁间的悬索按自重下垂，用柱间局部坐标求投影。
  for (int i = 0; i < W; i++) {
    float x = i / scale;
    float u = fract((camera + (x - 960) * 13 / focal - 3) / 14);
    float sag = 2.2f * u * (1 - u) * focal / 13;
    rect(x, 16 + sag, x + .73f / scale, 18 + sag, V{5, 10, 10});
    rect(x, 47 + .66f * sag, x + .73f / scale, 50 + .66f * sag, V{8, 15, 15});
  }
  expose(13);
  // 站台和护栏在车窗下沿形成长曝光。灯箱按轨道实际间距布置。
  for (int i = -1; i <= 12; i++) {
    float x = sx(i * 23 + 12, 5.8f);
    if (x < -1500 || x > 3200)
      continue;
    rect(x - 1051, 811, x + 30, 928, V{5, 22, 21});
    rect(x - 712, 823, x - 440, 840, jade * 1.42f);
    rect(x - 420, 823, x - 225, 840, jade * 1.16f);
    rect(x - 719, 859, x - 214, 863, jade * .33f);
    rect(x - 1489, 886, x + 540, 894, V{97, 129, 93});
    rect(x - 100, 780, x + 32, 1190, V{8, 20, 18});
    rect(x - 92, 810, x - 82, 1120, gold);
  }
  expose(5.8f);
  float pillar = sx(camera < 130 ? 0 : 260, 3.8f);
  V steel{6, 12, 13};
  rect(pillar - 1130, -1, pillar + 1130, 1081, steel);
  rect(pillar + 1090, -1, pillar + 1140, 1081, V{36, 48, 32});
  rect(pillar - 650, 100, pillar + 120, 142, amber * .39f);
  expose(3.8f);
  // 车厢悬挂系统的轻微起伏和镜头倾角，共同作用于整幅投影。
  const float ang = .043f + .0009f * sinf(phase * 6 * tau);
  const float lift = 1.7f * sinf(phase * 8 * tau) + .58f * sinf(phase * 21 * tau);
#pragma omp parallel for
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      float u = (x - W * .5f) * .924f, v = (y - H * .5f) * .924f;
      float a = clamp(u + v * ang + W * .5f, 0.f, W - 1.01f);
      float b = clamp(v - u * ang + H * .5f + lift * scale, 0.f, H - 1.01f);
      int i = int(b) * W + int(a);
      layer[y * W + x] = mix(mix(frame[i], frame[i + 1], fract(a)),
                             mix(frame[i + W], frame[i + W + 1], fract(a)), fract(b));
    }
  frame.swap(layer);
  fill(layer.begin(), layer.end(), V{});
  halo(.49f);
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      float u = x * 1.f / W, v = y * 1.f / H;
      V &c = frame[y * W + x];
      float edge = 1 - .23f * (sq(2 * u - 1) + sq(2 * v - 1));
      c = c * edge;
      c += V{36, 39, 23} * (step(.09f, 0.f, fabsf(.05f - v - .074f * u)) * step(.51f, .1f, u));
      c += V{4, 10, 8} * step(.12f, 0.f, fabsf(u - .86f));
      c += V{17, 18, 12} * (step(.035f, 0.f, fabsf(.096f - v - .074f * u)) * step(.35f, .13f, u));
    }
}
