//! Generate one exact TLC model mutation. The TLC solver must still execute.
use std::fs;
const OLD_MODULE: &str = "MODULE SceneAtomicity";
const NEW_MODULE: &str = "MODULE SceneAtomicityMutant";
const OLD_GUARD: &str = "  /\\ ~closed\n  /\\ ~present";
const NEW_GUARD: &str = "  /\\ ~present";

fn replace_once(input: &str, old: &str, new: &str) -> Result<String, String> {
    if old.is_empty() || input.matches(old).count() != 1 {
        return Err(format!("expected exactly one source anchor: {old:?}"));
    }
    Ok(input.replacen(old, new, 1))
}
fn mutate(input: &str) -> Result<String, String> {
    let renamed = replace_once(input, OLD_MODULE, NEW_MODULE)?;
    replace_once(&renamed, OLD_GUARD, NEW_GUARD)
}
fn main() -> Result<(), String> {
    let input = fs::read_to_string("formal/SceneAtomicity.tla").map_err(|e| e.to_string())?;
    fs::write("formal/SceneAtomicityMutant.tla", mutate(&input)?).map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_guard_and_module() {
        let input = format!("{OLD_MODULE}\n{OLD_GUARD}\nUNCHANGED");
        assert_eq!(mutate(&input).unwrap(), format!("{NEW_MODULE}\n{NEW_GUARD}\nUNCHANGED"));
    }
    #[test]
    fn missing_or_duplicate_guards_fail() {
        assert!(mutate(OLD_MODULE).is_err());
        assert!(mutate(&format!("{OLD_MODULE}\n{OLD_GUARD}\n{OLD_GUARD}")).is_err());
    }
    #[test]
    fn missing_or_duplicate_modules_fail() {
        assert!(mutate(OLD_GUARD).is_err());
        assert!(mutate(&format!("{OLD_MODULE}\n{OLD_MODULE}\n{OLD_GUARD}")).is_err());
    }
}
