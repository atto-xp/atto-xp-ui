# `make regen` needs the compiler; `make test` only needs clang and the committed IR.
CC ?= clang
ROOTS := probe_column probe_row probe_text probe_button probe_toggle probe_slider probe_field probe_field_byte probe_field_enter probe_field_text probe_root_parent probe_dec_len probe_dec_byte
.PHONY: test regen clean
test:
	mkdir -p .build
	clang -O2 -Wno-override-module -x ir generated/ui_probe.ll -c -o .build/ui_probe.o
	$(CC) -std=c11 -Wall -Wextra -Werror -UNDEBUG tests/ui_test.c .build/ui_probe.o -o .build/ui_test
	.build/ui_test
	node --test tests/*.test.mjs
regen:
	$(ATTOXP_COMPILER) --tree-shake $(addprefix --tree-shake-root=,$(ROOTS)) --target=host tests/ui_probe.atto > generated/ui_probe.ll
clean:
	rm -rf .build
