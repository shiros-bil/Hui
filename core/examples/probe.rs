use aicore::{game::*, model::*};
use serde_json::json;
fn main(){
    let all=|_: &str| true;
    for (name,l,h,heads,tok) in [("GPT-2 1.5B",48,1600,25,40.0),("GPT-3 175B",96,12288,96,300.0),("Llama2-7B",32,4096,32,2000.0),("Llama3-70B",80,8192,64,15000.0),("Llama3-405B",126,16384,128,15600.0)]{
        let c=ModelCfg{mtype:"llm".into(),arch:"transformer".into(),layers:l,hidden:h,heads,kv_heads:heads,vocab:50000,tokenizer:"bpe".into(),context:4096,train_tokens_b:tok,optimizer:"adamw".into(),lr:0.0003,batch_tokens_m:4.0,weight_decay:0.1,dropout:0.0,precision:"bf16".into(),finetune:"sft".into(),..Default::default()};
        let e=evaluate(&c,&all,0.7,0.0);
        let (pt,_)=param_counts(&c);
        println!("{name}: {:.1}B loss {:.3} {:?}",pt/1e9,e.loss,e.benches.iter().map(|b|format!("{}={}",b.0,b.1)).collect::<Vec<_>>());
    }
    let mut g=Game::new(Config{start_year:1990,capital:10000.0,..Default::default()});
    println!("1990 start cash {:.0} devices {:?} research {:?}",g.cash,g.devices,g.research_done);
    g.tick(365); println!("after 1y cash {:.0}",g.cash);
    let mut g=Game::new(Config{start_year:2024,capital:1e9,..Default::default()});
    println!("2024 cash {:.0} devices {:?}",g.cash,g.devices);
    let r=g.command(&json!({"cmd":"rent_device","id":"h100","qty":1024})); println!("{r}");
    let c=ModelCfg{name:"Big".into(),mtype:"llm".into(),arch:"transformer".into(),layers:80,hidden:8192,heads:64,kv_heads:8,vocab:128000,tokenizer:"bpe".into(),context:8192,train_tokens_b:2000.0,datasets:vec!["fineweb".into()],use_custom:false,optimizer:"adamw".into(),lr:0.00015,batch_tokens_m:16.0,weight_decay:0.1,dropout:0.0,precision:"bf16".into(),device:"h100".into(),device_count:1024,grad_ckpt:true,grad_accum:4,..Default::default()};
    let p=g.plan(&c); println!("70B plan: days {:.1} mfu {:.2} mem {:.1}GB err {:?} warn {:?}",p.days,p.mfu,p.mem_per_device_gb,p.errors,p.warnings);
}
