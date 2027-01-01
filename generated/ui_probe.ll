; ModuleID = 'oreslang-source'
source_filename = "oreslang-source"

define i64 @probe_column() {
entry:
  %call = call i64 @__ores_module_1.column()
  ret i64 %call
}

define i64 @probe_row() {
entry:
  %call = call i64 @__ores_module_1.row()
  ret i64 %call
}

define i64 @probe_text() {
entry:
  %call = call i64 @__ores_module_1.text()
  ret i64 %call
}

define i64 @probe_button() {
entry:
  %call = call i64 @__ores_module_1.button()
  ret i64 %call
}

define i64 @probe_toggle() {
entry:
  %call = call i64 @__ores_module_1.toggle()
  ret i64 %call
}

define i64 @probe_slider() {
entry:
  %call = call i64 @__ores_module_1.slider()
  ret i64 %call
}

define i64 @probe_field() {
entry:
  %call = call i64 @__ores_module_1.field()
  ret i64 %call
}

define i64 @probe_field_byte(i64 %field, i64 %action) {
entry:
  %field.slot = alloca i64, align 8
  store i64 %field, ptr %field.slot, align 4
  %action.slot = alloca i64, align 8
  store i64 %action, ptr %action.slot, align 4
  %field.read = load i64, ptr %field.slot, align 4
  %action.read = load i64, ptr %action.slot, align 4
  %call = call i64 @__ores_module_1.field_byte(i64 %field.read, i64 %action.read)
  ret i64 %call
}

define i64 @probe_field_enter(i64 %field) {
entry:
  %field.slot = alloca i64, align 8
  store i64 %field, ptr %field.slot, align 4
  %field.read = load i64, ptr %field.slot, align 4
  %call = call i64 @__ores_module_1.field_enter(i64 %field.read)
  ret i64 %call
}

define i64 @probe_field_text(i64 %field) {
entry:
  %field.slot = alloca i64, align 8
  store i64 %field, ptr %field.slot, align 4
  %field.read = load i64, ptr %field.slot, align 4
  %call = call i64 @__ores_module_1.field_text(i64 %field.read)
  ret i64 %call
}

define i64 @probe_root_parent() {
entry:
  %call = call i64 @__ores_module_1.root_parent()
  ret i64 %call
}

define i64 @probe_dec_len(i64 %v) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %v.read = load i64, ptr %v.slot, align 4
  %call = call i64 @__ores_module_1.dec_len(i64 %v.read)
  ret i64 %call
}

define i64 @probe_dec_byte(i64 %v, i64 %pos) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %pos.slot = alloca i64, align 8
  store i64 %pos, ptr %pos.slot, align 4
  %v.read = load i64, ptr %v.slot, align 4
  %pos.read = load i64, ptr %pos.slot, align 4
  %call = call i64 @__ores_module_1.dec_byte(i64 %v.read, i64 %pos.read)
  ret i64 %call
}

define i64 @__ores_module_1.column() {
entry:
  ret i64 1
}

define i64 @__ores_module_1.row() {
entry:
  ret i64 2
}

define i64 @__ores_module_1.text() {
entry:
  ret i64 3
}

define i64 @__ores_module_1.button() {
entry:
  ret i64 4
}

define i64 @__ores_module_1.toggle() {
entry:
  ret i64 5
}

define i64 @__ores_module_1.slider() {
entry:
  ret i64 6
}

define i64 @__ores_module_1.field() {
entry:
  ret i64 7
}

define i64 @__ores_module_1.field_byte(i64 %field, i64 %action) {
entry:
  %field.slot = alloca i64, align 8
  store i64 %field, ptr %field.slot, align 4
  %action.slot = alloca i64, align 8
  store i64 %action, ptr %action.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %action.read = load i64, ptr %action.slot, align 4
  %field.read = load i64, ptr %field.slot, align 4
  %add.checked = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 %field.read, i64 1)
  %add.value = extractvalue { i64, i1 } %add.checked, 0
  %add.overflow = extractvalue { i64, i1 } %add.checked, 1
  br i1 %add.overflow, label %add.trap, label %add.ok

exit.cleanup:                                     ; preds = %sub.ok18, %guard.return10, %guard.return
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

add.trap:                                         ; preds = %entry
  call void @llvm.trap()
  unreachable

add.ok:                                           ; preds = %entry
  %cmp.le.i1 = icmp sle i64 %action.read, %add.value
  %cmp.bool = zext i1 %cmp.le.i1 to i64
  %return.guard.cond.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

guard.return:                                     ; preds = %add.ok
  store i64 0, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next:                                       ; preds = %add.ok
  %action.read1 = load i64, ptr %action.slot, align 4
  %field.read2 = load i64, ptr %field.slot, align 4
  %add.checked3 = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 %field.read2, i64 256)
  %add.value4 = extractvalue { i64, i1 } %add.checked3, 0
  %add.overflow5 = extractvalue { i64, i1 } %add.checked3, 1
  br i1 %add.overflow5, label %add.trap6, label %add.ok7

add.trap6:                                        ; preds = %guard.next
  call void @llvm.trap()
  unreachable

add.ok7:                                          ; preds = %guard.next
  %cmp.gt.i1 = icmp sgt i64 %action.read1, %add.value4
  %cmp.bool8 = zext i1 %cmp.gt.i1 to i64
  %return.guard.cond.i19 = icmp ne i64 %cmp.bool8, 0
  br i1 %return.guard.cond.i19, label %guard.return10, label %guard.next11

guard.return10:                                   ; preds = %add.ok7
  store i64 0, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next11:                                     ; preds = %add.ok7
  %action.read12 = load i64, ptr %action.slot, align 4
  %field.read13 = load i64, ptr %field.slot, align 4
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %action.read12, i64 %field.read13)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

sub.trap:                                         ; preds = %guard.next11
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %guard.next11
  %sub.checked14 = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %sub.value, i64 1)
  %sub.value15 = extractvalue { i64, i1 } %sub.checked14, 0
  %sub.overflow16 = extractvalue { i64, i1 } %sub.checked14, 1
  br i1 %sub.overflow16, label %sub.trap17, label %sub.ok18

sub.trap17:                                       ; preds = %sub.ok
  call void @llvm.trap()
  unreachable

sub.ok18:                                         ; preds = %sub.ok
  store i64 %sub.value15, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

define i64 @__ores_module_1.field_enter(i64 %field) {
entry:
  %field.slot = alloca i64, align 8
  store i64 %field, ptr %field.slot, align 4
  %field.read = load i64, ptr %field.slot, align 4
  %add.checked = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 %field.read, i64 258)
  %add.value = extractvalue { i64, i1 } %add.checked, 0
  %add.overflow = extractvalue { i64, i1 } %add.checked, 1
  br i1 %add.overflow, label %add.trap, label %add.ok

add.trap:                                         ; preds = %entry
  call void @llvm.trap()
  unreachable

add.ok:                                           ; preds = %entry
  ret i64 %add.value
}

define i64 @__ores_module_1.field_text(i64 %field) {
entry:
  %field.slot = alloca i64, align 8
  store i64 %field, ptr %field.slot, align 4
  %field.read = load i64, ptr %field.slot, align 4
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 0, i64 %field.read)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

sub.trap:                                         ; preds = %entry
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %entry
  ret i64 %sub.value
}

define i64 @__ores_module_1.root_parent() {
entry:
  ret i64 -1
}

define i64 @__ores_module_1.dec_len(i64 %v) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %v.read = load i64, ptr %v.slot, align 4
  %cmp.lt.i1 = icmp slt i64 %v.read, 0
  %cmp.bool = zext i1 %cmp.lt.i1 to i64
  %return.guard.cond.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

exit.cleanup:                                     ; preds = %guard.next, %add.ok
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

guard.return:                                     ; preds = %entry
  %v.read1 = load i64, ptr %v.slot, align 4
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 0, i64 %v.read1)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

guard.next:                                       ; preds = %entry
  %v.read2 = load i64, ptr %v.slot, align 4
  %call3 = call i64 @__ores_module_1.digits_from(i64 %v.read2, i64 1, i64 10)
  store i64 %call3, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

sub.trap:                                         ; preds = %guard.return
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %guard.return
  %call = call i64 @__ores_module_1.digits_from(i64 %sub.value, i64 1, i64 10)
  %add.checked = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 1, i64 %call)
  %add.value = extractvalue { i64, i1 } %add.checked, 0
  %add.overflow = extractvalue { i64, i1 } %add.checked, 1
  br i1 %add.overflow, label %add.trap, label %add.ok

add.trap:                                         ; preds = %sub.ok
  call void @llvm.trap()
  unreachable

add.ok:                                           ; preds = %sub.ok
  store i64 %add.value, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

define i64 @__ores_module_1.dec_byte(i64 %v, i64 %pos) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %pos.slot = alloca i64, align 8
  store i64 %pos, ptr %pos.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %v.read = load i64, ptr %v.slot, align 4
  %cmp.lt.i1 = icmp slt i64 %v.read, 0
  %cmp.bool = zext i1 %cmp.lt.i1 to i64
  %logic.left.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %logic.left.i1, label %logic.rhs, label %logic.merge

exit.cleanup:                                     ; preds = %guard.next7, %sub.ok14, %guard.return
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

logic.rhs:                                        ; preds = %entry
  %pos.read = load i64, ptr %pos.slot, align 4
  %cmp.eq.i1 = icmp eq i64 %pos.read, 0
  %cmp.bool1 = zext i1 %cmp.eq.i1 to i64
  %logic.right.i1 = icmp ne i64 %cmp.bool1, 0
  %logic.right.bool = zext i1 %logic.right.i1 to i64
  br label %logic.merge

logic.merge:                                      ; preds = %logic.rhs, %entry
  %logic.value = phi i64 [ 0, %entry ], [ %logic.right.bool, %logic.rhs ]
  %return.guard.cond.i1 = icmp ne i64 %logic.value, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

guard.return:                                     ; preds = %logic.merge
  store i64 45, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next:                                       ; preds = %logic.merge
  %v.read2 = load i64, ptr %v.slot, align 4
  %cmp.lt.i13 = icmp slt i64 %v.read2, 0
  %cmp.bool4 = zext i1 %cmp.lt.i13 to i64
  %return.guard.cond.i15 = icmp ne i64 %cmp.bool4, 0
  br i1 %return.guard.cond.i15, label %guard.return6, label %guard.next7

guard.return6:                                    ; preds = %guard.next
  %v.read8 = load i64, ptr %v.slot, align 4
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 0, i64 %v.read8)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

guard.next7:                                      ; preds = %guard.next
  %v.read15 = load i64, ptr %v.slot, align 4
  %pos.read16 = load i64, ptr %pos.slot, align 4
  %call17 = call i64 @__ores_module_1.unsigned_byte(i64 %v.read15, i64 %pos.read16)
  store i64 %call17, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

sub.trap:                                         ; preds = %guard.return6
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %guard.return6
  %pos.read9 = load i64, ptr %pos.slot, align 4
  %sub.checked10 = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %pos.read9, i64 1)
  %sub.value11 = extractvalue { i64, i1 } %sub.checked10, 0
  %sub.overflow12 = extractvalue { i64, i1 } %sub.checked10, 1
  br i1 %sub.overflow12, label %sub.trap13, label %sub.ok14

sub.trap13:                                       ; preds = %sub.ok
  call void @llvm.trap()
  unreachable

sub.ok14:                                         ; preds = %sub.ok
  %call = call i64 @__ores_module_1.unsigned_byte(i64 %sub.value, i64 %sub.value11)
  store i64 %call, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

define internal i64 @__ores_module_1.unsigned_byte(i64 %v, i64 %pos) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %pos.slot = alloca i64, align 8
  store i64 %pos, ptr %pos.slot, align 4
  %v.read = load i64, ptr %v.slot, align 4
  %v.read1 = load i64, ptr %v.slot, align 4
  %call = call i64 @__ores_module_1.digits_from(i64 %v.read1, i64 1, i64 10)
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %call, i64 1)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

sub.trap:                                         ; preds = %entry
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %entry
  %pos.read = load i64, ptr %pos.slot, align 4
  %sub.checked2 = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %sub.value, i64 %pos.read)
  %sub.value3 = extractvalue { i64, i1 } %sub.checked2, 0
  %sub.overflow4 = extractvalue { i64, i1 } %sub.checked2, 1
  br i1 %sub.overflow4, label %sub.trap5, label %sub.ok6

sub.trap5:                                        ; preds = %sub.ok
  call void @llvm.trap()
  unreachable

sub.ok6:                                          ; preds = %sub.ok
  %call7 = call i64 @__ores_module_1.power_of_ten(i64 %sub.value3)
  %call8 = call i64 @__ores_module_1.digit(i64 %v.read, i64 %call7)
  %add.checked = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 48, i64 %call8)
  %add.value = extractvalue { i64, i1 } %add.checked, 0
  %add.overflow = extractvalue { i64, i1 } %add.checked, 1
  br i1 %add.overflow, label %add.trap, label %add.ok

add.trap:                                         ; preds = %sub.ok6
  call void @llvm.trap()
  unreachable

add.ok:                                           ; preds = %sub.ok6
  ret i64 %add.value
}

define internal i64 @__ores_module_1.digits_from(i64 %v, i64 %count, i64 %limit) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %count.slot = alloca i64, align 8
  store i64 %count, ptr %count.slot, align 4
  %limit.slot = alloca i64, align 8
  store i64 %limit, ptr %limit.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %v.read = load i64, ptr %v.slot, align 4
  %limit.read = load i64, ptr %limit.slot, align 4
  %cmp.lt.i1 = icmp slt i64 %v.read, %limit.read
  %cmp.bool = zext i1 %cmp.lt.i1 to i64
  %return.guard.cond.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

exit.cleanup:                                     ; preds = %mul.ok, %guard.return
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

guard.return:                                     ; preds = %entry
  %count.read = load i64, ptr %count.slot, align 4
  store i64 %count.read, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next:                                       ; preds = %entry
  %v.read1 = load i64, ptr %v.slot, align 4
  %count.read2 = load i64, ptr %count.slot, align 4
  %add.checked = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 %count.read2, i64 1)
  %add.value = extractvalue { i64, i1 } %add.checked, 0
  %add.overflow = extractvalue { i64, i1 } %add.checked, 1
  br i1 %add.overflow, label %add.trap, label %add.ok

add.trap:                                         ; preds = %guard.next
  call void @llvm.trap()
  unreachable

add.ok:                                           ; preds = %guard.next
  %limit.read3 = load i64, ptr %limit.slot, align 4
  %mul.checked = call { i64, i1 } @llvm.smul.with.overflow.i64(i64 %limit.read3, i64 10)
  %mul.value = extractvalue { i64, i1 } %mul.checked, 0
  %mul.overflow = extractvalue { i64, i1 } %mul.checked, 1
  br i1 %mul.overflow, label %mul.trap, label %mul.ok

mul.trap:                                         ; preds = %add.ok
  call void @llvm.trap()
  unreachable

mul.ok:                                           ; preds = %add.ok
  %call = call i64 @__ores_module_1.digits_from(i64 %v.read1, i64 %add.value, i64 %mul.value)
  store i64 %call, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

define internal i64 @__ores_module_1.power_of_ten(i64 %exponent) {
entry:
  %exponent.slot = alloca i64, align 8
  store i64 %exponent, ptr %exponent.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %exponent.read = load i64, ptr %exponent.slot, align 4
  %cmp.le.i1 = icmp sle i64 %exponent.read, 0
  %cmp.bool = zext i1 %cmp.le.i1 to i64
  %return.guard.cond.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

exit.cleanup:                                     ; preds = %mul.ok, %guard.return
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

guard.return:                                     ; preds = %entry
  store i64 1, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next:                                       ; preds = %entry
  %exponent.read1 = load i64, ptr %exponent.slot, align 4
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %exponent.read1, i64 1)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

sub.trap:                                         ; preds = %guard.next
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %guard.next
  %call = call i64 @__ores_module_1.power_of_ten(i64 %sub.value)
  %mul.checked = call { i64, i1 } @llvm.smul.with.overflow.i64(i64 10, i64 %call)
  %mul.value = extractvalue { i64, i1 } %mul.checked, 0
  %mul.overflow = extractvalue { i64, i1 } %mul.checked, 1
  br i1 %mul.overflow, label %mul.trap, label %mul.ok

mul.trap:                                         ; preds = %sub.ok
  call void @llvm.trap()
  unreachable

mul.ok:                                           ; preds = %sub.ok
  store i64 %mul.value, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

define internal i64 @__ores_module_1.digit(i64 %v, i64 %place) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %place.slot = alloca i64, align 8
  store i64 %place, ptr %place.slot, align 4
  %v.read = load i64, ptr %v.slot, align 4
  %place.read = load i64, ptr %place.slot, align 4
  %mul.checked = call { i64, i1 } @llvm.smul.with.overflow.i64(i64 %place.read, i64 10)
  %mul.value = extractvalue { i64, i1 } %mul.checked, 0
  %mul.overflow = extractvalue { i64, i1 } %mul.checked, 1
  br i1 %mul.overflow, label %mul.trap, label %mul.ok

mul.trap:                                         ; preds = %entry
  call void @llvm.trap()
  unreachable

mul.ok:                                           ; preds = %entry
  %call = call i64 @__ores_module_1.strip_above(i64 %v.read, i64 %mul.value)
  %place.read1 = load i64, ptr %place.slot, align 4
  %call2 = call i64 @__ores_module_1.count_fits(i64 %call, i64 %place.read1, i64 0)
  ret i64 %call2
}

define internal i64 @__ores_module_1.strip_above(i64 %v, i64 %limit) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %limit.slot = alloca i64, align 8
  store i64 %limit, ptr %limit.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %v.read = load i64, ptr %v.slot, align 4
  %limit.read = load i64, ptr %limit.slot, align 4
  %cmp.lt.i1 = icmp slt i64 %v.read, %limit.read
  %cmp.bool = zext i1 %cmp.lt.i1 to i64
  %return.guard.cond.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

exit.cleanup:                                     ; preds = %sub.ok, %guard.return
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

guard.return:                                     ; preds = %entry
  %v.read1 = load i64, ptr %v.slot, align 4
  store i64 %v.read1, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next:                                       ; preds = %entry
  %v.read2 = load i64, ptr %v.slot, align 4
  %v.read3 = load i64, ptr %v.slot, align 4
  %limit.read4 = load i64, ptr %limit.slot, align 4
  %call = call i64 @__ores_module_1.largest_multiple(i64 %v.read3, i64 %limit.read4)
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %v.read2, i64 %call)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

sub.trap:                                         ; preds = %guard.next
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %guard.next
  %limit.read5 = load i64, ptr %limit.slot, align 4
  %call6 = call i64 @__ores_module_1.strip_above(i64 %sub.value, i64 %limit.read5)
  store i64 %call6, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

define internal i64 @__ores_module_1.largest_multiple(i64 %v, i64 %step) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %step.slot = alloca i64, align 8
  store i64 %step, ptr %step.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %step.read = load i64, ptr %step.slot, align 4
  %step.read1 = load i64, ptr %step.slot, align 4
  %add.checked = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 %step.read, i64 %step.read1)
  %add.value = extractvalue { i64, i1 } %add.checked, 0
  %add.overflow = extractvalue { i64, i1 } %add.checked, 1
  br i1 %add.overflow, label %add.trap, label %add.ok

exit.cleanup:                                     ; preds = %add.ok10, %guard.return
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

add.trap:                                         ; preds = %entry
  call void @llvm.trap()
  unreachable

add.ok:                                           ; preds = %entry
  %v.read = load i64, ptr %v.slot, align 4
  %cmp.gt.i1 = icmp sgt i64 %add.value, %v.read
  %cmp.bool = zext i1 %cmp.gt.i1 to i64
  %return.guard.cond.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

guard.return:                                     ; preds = %add.ok
  %step.read2 = load i64, ptr %step.slot, align 4
  store i64 %step.read2, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next:                                       ; preds = %add.ok
  %v.read3 = load i64, ptr %v.slot, align 4
  %step.read4 = load i64, ptr %step.slot, align 4
  %step.read5 = load i64, ptr %step.slot, align 4
  %add.checked6 = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 %step.read4, i64 %step.read5)
  %add.value7 = extractvalue { i64, i1 } %add.checked6, 0
  %add.overflow8 = extractvalue { i64, i1 } %add.checked6, 1
  br i1 %add.overflow8, label %add.trap9, label %add.ok10

add.trap9:                                        ; preds = %guard.next
  call void @llvm.trap()
  unreachable

add.ok10:                                         ; preds = %guard.next
  %call = call i64 @__ores_module_1.largest_multiple(i64 %v.read3, i64 %add.value7)
  store i64 %call, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

define internal i64 @__ores_module_1.count_fits(i64 %v, i64 %place, i64 %count) {
entry:
  %v.slot = alloca i64, align 8
  store i64 %v, ptr %v.slot, align 4
  %place.slot = alloca i64, align 8
  store i64 %place, ptr %place.slot, align 4
  %count.slot = alloca i64, align 8
  store i64 %count, ptr %count.slot, align 4
  %return.snapshot.slot = alloca i64, align 8
  %v.read = load i64, ptr %v.slot, align 4
  %place.read = load i64, ptr %place.slot, align 4
  %cmp.lt.i1 = icmp slt i64 %v.read, %place.read
  %cmp.bool = zext i1 %cmp.lt.i1 to i64
  %return.guard.cond.i1 = icmp ne i64 %cmp.bool, 0
  br i1 %return.guard.cond.i1, label %guard.return, label %guard.next

exit.cleanup:                                     ; preds = %add.ok, %guard.return
  %return.snapshot = load i64, ptr %return.snapshot.slot, align 4
  ret i64 %return.snapshot

guard.return:                                     ; preds = %entry
  %count.read = load i64, ptr %count.slot, align 4
  store i64 %count.read, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup

guard.next:                                       ; preds = %entry
  %v.read1 = load i64, ptr %v.slot, align 4
  %place.read2 = load i64, ptr %place.slot, align 4
  %sub.checked = call { i64, i1 } @llvm.ssub.with.overflow.i64(i64 %v.read1, i64 %place.read2)
  %sub.value = extractvalue { i64, i1 } %sub.checked, 0
  %sub.overflow = extractvalue { i64, i1 } %sub.checked, 1
  br i1 %sub.overflow, label %sub.trap, label %sub.ok

sub.trap:                                         ; preds = %guard.next
  call void @llvm.trap()
  unreachable

sub.ok:                                           ; preds = %guard.next
  %place.read3 = load i64, ptr %place.slot, align 4
  %count.read4 = load i64, ptr %count.slot, align 4
  %add.checked = call { i64, i1 } @llvm.sadd.with.overflow.i64(i64 %count.read4, i64 1)
  %add.value = extractvalue { i64, i1 } %add.checked, 0
  %add.overflow = extractvalue { i64, i1 } %add.checked, 1
  br i1 %add.overflow, label %add.trap, label %add.ok

add.trap:                                         ; preds = %sub.ok
  call void @llvm.trap()
  unreachable

add.ok:                                           ; preds = %sub.ok
  %call = call i64 @__ores_module_1.count_fits(i64 %sub.value, i64 %place.read3, i64 %add.value)
  store i64 %call, ptr %return.snapshot.slot, align 4
  br label %exit.cleanup
}

; Function Attrs: nocallback nofree nosync nounwind speculatable willreturn memory(none)
declare { i64, i1 } @llvm.sadd.with.overflow.i64(i64, i64) #0

; Function Attrs: cold noreturn nounwind memory(inaccessiblemem: write)
declare void @llvm.trap() #1

; Function Attrs: nocallback nofree nosync nounwind speculatable willreturn memory(none)
declare { i64, i1 } @llvm.ssub.with.overflow.i64(i64, i64) #0

; Function Attrs: nocallback nofree nosync nounwind speculatable willreturn memory(none)
declare { i64, i1 } @llvm.smul.with.overflow.i64(i64, i64) #0

attributes #0 = { nocallback nofree nosync nounwind speculatable willreturn memory(none) }
attributes #1 = { cold noreturn nounwind memory(inaccessiblemem: write) }
