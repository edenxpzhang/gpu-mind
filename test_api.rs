use slotmap::{new_key_type, KeyData};

new_key_type! {
    pub struct TestKey;
}

fn main() {
    let key = TestKey::null();
    let data = key.data();
    
    // 尝试调用可能的方法
    println!("KeyData as u64: {}", data.as_ffi());
    
    // 尝试反序列化
    let reconstructed = KeyData::from_ffi(data.as_ffi());
    println!("Reconstructed: {:?}", reconstructed);
    
    // 尝试序列化
    let serialized = data.as_ffi();
    println!("Serialized: {}", serialized);
}