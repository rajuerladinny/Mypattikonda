//! Typing Telugu or Kannada with English letters, in the visitor's browser (WebAssembly).
//! The page sends each word as it is finished (space or punctuation) and puts back the converted word.
//! The scheme is in `fuzzy::from_latin`.

use fuzzy::{from_latin, Script};

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len.max(1));
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// # Safety
/// `ptr` and `len` must come from `alloc` (or a result of this module) and be freed only once.
#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    drop(Vec::from_raw_parts(ptr, 0, len.max(1)));
}

fn give(s: String) -> u64 {
    let bytes = s.into_bytes().into_boxed_slice();
    let len = bytes.len();
    let ptr = Box::into_raw(bytes) as *mut u8 as usize;
    ((ptr as u64) << 32) | len as u64
}

pub fn convert(text: &str, script: u32) -> String {
    from_latin(
        text,
        if script == 1 {
            Script::Kannada
        } else {
            Script::Telugu
        },
    )
}

/// Convert text (0 = Telugu, 1 = Kannada).
///
/// # Safety
/// The text must be `len` bytes of memory from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn typing_convert(ptr: *const u8, len: usize, script: u32) -> u64 {
    let text = String::from_utf8_lossy(std::slice::from_raw_parts(ptr, len)).into_owned();
    give(convert(&text, script))
}

#[cfg(test)]
mod tests {
    use super::convert;

    #[test]
    fn both_scripts() {
        assert_eq!(convert("telugu", 0), "తెలుగు");
        assert_eq!(convert("kannaDa", 1), "ಕನ್ನಡ");
        assert_eq!(convert("SBI 2", 0), "SBI 2");
    }
}
