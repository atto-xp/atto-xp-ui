/* Runs the compiled UI library against printf, the independent decimal oracle. */
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
extern int64_t probe_column(void), probe_row(void), probe_text(void), probe_button(void);
extern int64_t probe_toggle(void), probe_slider(void);
extern int64_t probe_root_parent(void);
extern int64_t probe_dec_len(int64_t);
extern int64_t probe_dec_byte(int64_t, int64_t);
static void check(int64_t v) {
  char want[32], got[32];
  snprintf(want, sizeof want, "%lld", (long long)v);
  const int64_t len = probe_dec_len(v);
  assert(len == (int64_t)strlen(want));
  for (int64_t i = 0; i < len; ++i) got[i] = (char)probe_dec_byte(v, i);
  got[len] = 0;
  assert(!strcmp(got, want));
}
int main(void) {
  /* These values are ABI: see attoxp_guest_abi_v1.h. */
  assert(probe_column() == 1 && probe_row() == 2 && probe_text() == 3 && probe_button() == 4);
  assert(probe_toggle() == 5 && probe_slider() == 6);
  assert(probe_root_parent() == -1);
  for (int64_t v = -20000; v <= 20000; ++v) check(v);
  int64_t p = 1;
  for (int i = 0; i < 16; ++i) { check(p); check(p - 1); check(-p); check(p + 1); p *= 10; }
  check(99999999999999999LL);
  check(-99999999999999999LL);
  puts("ui.atto: PASS");
  return 0;
}
