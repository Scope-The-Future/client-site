import {useEffect, useRef, useState} from 'react';
import {ShoppingBag, Search, X, Plus, Minus, MapPin, Clock3, UtensilsCrossed, ReceiptText, ChevronRight, Check, Menu as MenuIcon, Heart, RefreshCw, Sandwich, CupSoda, IceCreamBowl, Cookie} from 'lucide-react';

const money = value => new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
function CategorySymbol({id}) { const Icon={burgers:Sandwich,snacks:Cookie,drinks:CupSoda,desserts:IceCreamBowl}[id]||UtensilsCrossed; return <Icon size={19} strokeWidth={1.6}/>; }
const statusNames = {preparing:'Готовится', completed:'Завершён', created:'Демо-заказ создан'};
const image = item => `/food/${item.image}.svg`;

function Quantity({value, onChange, name}) {
  return <div className="quantity"><button aria-label={`Убрать одну порцию: ${name}`} onClick={()=>onChange(value-1)}><Minus size={16}/></button><span aria-live="polite">{value}</span><button aria-label={`Добавить одну порцию: ${name}`} disabled={value>=20} onClick={()=>onChange(value+1)}><Plus size={16}/></button></div>;
}
function Dialog({title, onClose, children, className=''}) {
  const ref = useRef(null);
  useEffect(()=>{const node=ref.current; node.showModal(); return ()=>node.close();},[]);
  return <dialog ref={ref} className={className} onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose();}}><div className="dialog-inner"><div className="dialog-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Закрыть"><X/></button></div>{children}</div></dialog>;
}
export default function App() {
  const [catalog,setCatalog]=useState(null), [orders,setOrders]=useState([]), [localOrders,setLocalOrders]=useState([]);
  const [loading,setLoading]=useState(true), [error,setError]=useState(''), [attempt,setAttempt]=useState(0);
  const [category,setCategory]=useState('all'), [query,setQuery]=useState(''), [view,setView]=useState('menu');
  const [cart,setCart]=useState({}), [cartOpen,setCartOpen]=useState(false), [selected,setSelected]=useState(null);
  const [favorites,setFavorites]=useState([]), [toast,setToast]=useState(''), [orderFilter,setOrderFilter]=useState('all');
  const toastTimer=useRef(null);
  useEffect(()=>{
    let cancelled=false; const controller=new AbortController(); setLoading(true); setError('');
    const timeout=setTimeout(()=>controller.abort(),15000);
    async function load(){try{
      const responses=await Promise.all(['/api/demo/menu','/api/demo/orders'].map(url=>fetch(url,{signal:controller.signal})));
      if(responses.some(res=>!res.ok))throw new Error('API unavailable');
      const [menu,history]=await Promise.all(responses.map(res=>res.json()));
      if(!Array.isArray(menu.products)||!Array.isArray(menu.categories)||!Array.isArray(history))throw new Error('Invalid response');
      if(!cancelled){setCatalog(menu);setOrders(history);}
    }catch(err){if(!cancelled)setError('Не удалось загрузить меню. Убедитесь, что order-service запущен, и попробуйте ещё раз.');}
    finally{clearTimeout(timeout);if(!cancelled)setLoading(false);}}
    load();return ()=>{cancelled=true;clearTimeout(timeout);controller.abort();};
  },[attempt]);
  useEffect(()=>()=>clearTimeout(toastTimer.current),[]);
  function notify(message){setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3500);}
  const products=catalog?.products||[];
  const cartItems=products.filter(p=>cart[p.id]>0);
  const count=Object.values(cart).reduce((a,b)=>a+b,0);
  const total=cartItems.reduce((sum,p)=>sum+p.price*cart[p.id],0);
  const visible=products.filter(p=>(category==='all'||category===p.category_id)&&(p.name+' '+p.description).toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru').trim()));
  function quantity(id,value){setCart(previous=>{const next={...previous};if(value<=0)delete next[id];else next[id]=Math.min(20,value);return next;});}
  function add(item){setCart(previous=>({...previous,[item.id]:Math.min(20,(previous[item.id]||0)+1)}));notify(`${item.name} в корзине`);}
  function favorite(id){setFavorites(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
  function checkout(){if(!count)return;
    const id=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`;
    setLocalOrders(old=>[{id,label:`Д-${String(old.length+1).padStart(3,'0')}`,status:'created',created_at:'Только что · в этом браузере',items:cartItems.map(p=>({product_id:p.id,quantity:cart[p.id]}))},...old]);
    setCart({});setCartOpen(false);setView('orders');setOrderFilter('all');notify('Демо-заказ создан. На кухню ничего не отправлено.');
  }
  function repeat(order){const next={};for(const line of order.items){if(products.some(p=>p.id===line.product_id))next[line.product_id]=Math.min(20,line.quantity);}setCart(next);setCartOpen(true);}
  const history=[...localOrders,...orders].filter(order=>orderFilter==='all'||(orderFilter==='active'?order.status!=='completed':order.status==='completed'));
  function basket(){return <><div className="basket-subtitle"><span className="tiny-dot"/> Самовывоз · демо-ресторан</div>{cartItems.length?<><div className="basket-lines">{cartItems.map(p=><div className="basket-line" key={p.id}><img src={image(p)} alt=""/><div><strong>{p.name}</strong><span>{money(p.price)}</span><Quantity name={p.name} value={cart[p.id]} onChange={v=>quantity(p.id,v)}/></div><button className="remove" aria-label={`Удалить ${p.name}`} onClick={()=>quantity(p.id,0)}><X size={15}/></button></div>)}</div><div className="basket-total"><span>Итого</span><strong>{money(total)}</strong></div><button className="primary full" onClick={checkout}>Создать демо-заказ <ChevronRight size={18}/></button><p className="fine">Без оплаты и отправки на кухню.<br/>Заказ сохранится только до обновления страницы.</p></>:<div className="empty-cart"><div className="empty-bag"><ShoppingBag size={36} strokeWidth={1.3}/></div><h3>Здесь будет вкусно</h3><p>Добавьте что-нибудь из меню.<br/>Начнём с любимого бургера?</p></div>}</>;}
  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#menu" onClick={e=>{e.preventDefault();setView('menu');}} aria-label="Есть! — меню"><span className="brand-symbol"><UtensilsCrossed size={24}/></span>есть<span className="brand-dot">!</span></a><span className="brand-caption">хороший повод поесть</span><nav className="topnav" aria-label="Основная навигация"><button className={view==='menu'?'active':''} onClick={()=>setView('menu')}>Меню</button><button className={view==='orders'?'active':''} onClick={()=>setView('orders')}>Мои заказы</button></nav><span className="demo-chip">Демо-версия</span><button className="header-cart" onClick={()=>setCartOpen(true)} aria-label={`Корзина, товаров: ${count}`}><ShoppingBag size={19}/><span>{count?money(total):'Корзина'}</span><b>{count}</b></button></header>
    <div className="location-bar"><MapPin size={16}/><span>Демо-ресторан</span><span className="divider"/>Самовывоз <span className="location-note">Адрес и способ получения — заглушки</span></div>
    <main className="page"><div className="content">
      {view==='menu'?<>
        <section className="hero"><div className="hero-copy"><span className="eyebrow">ТВОЙ ВКУСНЫЙ ПЕРЕРЫВ</span><h1>Хороший день<br/>начинается с <em>«есть!»</em></h1><p>Любимые бургеры, хрустящие снеки<br/>и что-нибудь прохладное. Соберём?</p><button className="hero-button" onClick={()=>{setCategory('burgers');document.getElementById('catalog')?.scrollIntoView({behavior:'smooth',block:'start'});}}>Выбрать бургер <ChevronRight size={18}/></button></div><div className="hero-art" aria-hidden="true"><div className="hero-circle"/><img className="hero-fries" src="/food/fries.svg" alt=""/><img className="hero-burger" src="/food/double.svg" alt=""/><span className="hero-sticker">Вкусно<br/>быть собой</span><span className="spark one">✳</span><span className="spark two">✦</span></div></section>
        <section className="menu-section" id="catalog"><div className="section-heading"><div><span className="eyebrow muted">ЧТО БУДЕМ ЕСТЬ?</span><h2>Наше меню <span>{products.length||'—'}</span></h2></div><label className="search"><Search size={19}/><input aria-label="Поиск блюда" placeholder="Найти что-нибудь вкусное" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Очистить поиск" onClick={()=>setQuery('')}><X size={16}/></button>}</label></div>
          <nav className="categories" aria-label="Категории меню"><button className={category==='all'?'selected':''} aria-pressed={category==='all'} onClick={()=>setCategory('all')}><span>✦</span>Всё меню</button>{(catalog?.categories||[]).map(c=><button key={c.id} aria-pressed={category===c.id} className={category===c.id?'selected':''} onClick={()=>setCategory(c.id)}><span aria-hidden="true"><CategorySymbol id={c.id}/></span>{c.name}</button>)}</nav>
          <p className="menu-note">Категории, блюда и цены демонстрационные — состав меню ещё изменится.</p>
          {loading?<div className="product-grid" aria-label="Загрузка меню" aria-busy="true">{Array.from({length:6},(_,i)=><div className="skeleton" key={i}/>)}</div>:error?<div className="state"><h3>Меню пока недоступно</h3><p>{error}</p><button className="primary" onClick={()=>setAttempt(a=>a+1)}><RefreshCw size={17}/>Повторить</button></div>:visible.length?<div className="product-grid">{visible.map(p=><article className="product" key={p.id}><div className={`product-visual ${p.image}`}>{p.badge&&<span className="product-badge">{p.badge}</span>}<button className={`favorite ${favorites.includes(p.id)?'is-favorite':''}`} onClick={()=>favorite(p.id)} aria-label={`${favorites.includes(p.id)?'Убрать из':'Добавить в'} избранное: ${p.name}`} aria-pressed={favorites.includes(p.id)}><Heart size={18} fill={favorites.includes(p.id)?'currentColor':'none'}/></button><button className="product-open" onClick={()=>setSelected(p)} aria-label={`Подробнее: ${p.name}`}><img src={image(p)} alt={p.name}/></button></div><div className="product-body"><span className="weight">{p.weight}</span><button className="product-title" onClick={()=>setSelected(p)}>{p.name}</button><p>{p.description}</p><div className="product-bottom"><strong>{money(p.price)}</strong>{cart[p.id]?<Quantity name={p.name} value={cart[p.id]} onChange={v=>quantity(p.id,v)}/>:<button className="add" onClick={()=>add(p)} aria-label={`Добавить ${p.name} в корзину`}><Plus size={19}/><span>Добавить</span></button>}</div></div></article>)}</div>:<div className="state"><Search size={30}/><h3>Такого блюда пока нет</h3><p>Попробуйте другое название или категорию.</p><button className="text-button" onClick={()=>{setQuery('');setCategory('all');}}>Показать всё меню</button></div>}
        </section>
      </>:<section className="orders-section"><span className="eyebrow muted">ВСЁ В ОДНОМ МЕСТЕ</span><h1>Мои заказы</h1><p className="orders-intro">Вкусные планы и маленькая история ваших перерывов.</p><div className="notice"><ReceiptText size={20}/><span>Это примеры заказов. Демо-заказы из корзины не отправляются в ресторан и исчезают при обновлении страницы.</span></div><div className="order-filters">{[['all','Все'],['active','Активные'],['completed','Завершённые']].map(([id,label])=><button key={id} className={orderFilter===id?'selected':''} onClick={()=>setOrderFilter(id)}>{label}</button>)}</div>{loading?<p>Загружаем заказы…</p>:error?<div className="state"><p>{error}</p><button className="primary" onClick={()=>setAttempt(a=>a+1)}>Повторить</button></div>:history.length?history.map(order=>{const lines=order.items.map(i=>({...i,product:products.find(p=>p.id===i.product_id)})).filter(i=>i.product);return <article className="order-card" key={order.id}><div className="order-head"><div><h3>Заказ № {order.label}</h3><span>{order.created_at}</span></div><span className={`status ${order.status}`}>{order.status==='completed'?<Check size={15}/>:<Clock3 size={15}/>} {statusNames[order.status]||order.status}</span></div><div className="order-items">{lines.map(line=><div key={line.product_id}><img src={image(line.product)} alt=""/><span>{line.product.name}<small>{line.quantity} шт.</small></span><strong>{money(line.quantity*line.product.price)}</strong></div>)}</div><div className="order-footer"><strong>{money(lines.reduce((sum,i)=>sum+i.quantity*i.product.price,0))}</strong><button className="secondary" onClick={()=>repeat(order)}>Повторить в корзине</button></div></article>;}):<div className="state"><ReceiptText size={32}/><h3>Здесь пока пусто</h3><p>Самое время заглянуть в меню.</p><button className="primary" onClick={()=>setView('menu')}>Открыть меню</button></div>}</section>}
      <footer className="footer"><span className="footer-brand">есть!</span><p>Еда, которая делает день.</p><small>Демонстрационный интерфейс · Все данные — заглушки</small></footer>
    </div><aside className="basket"><div className="basket-heading"><h2>Мой заказ</h2><span>{count}</span></div>{basket()}<div className="basket-tip"><span>✳</span><p>Маленький перерыв.<br/><strong>Большое удовольствие.</strong></p></div></aside></main>
    <nav className="mobile-nav" aria-label="Навигация на телефоне"><button className={view==='menu'?'active':''} onClick={()=>setView('menu')}><MenuIcon size={22}/>Меню</button><button className={view==='orders'?'active':''} onClick={()=>setView('orders')}><ReceiptText size={22}/>Заказы</button><button onClick={()=>setCartOpen(true)}><span className="mobile-cart-icon"><ShoppingBag size={22}/>{count>0&&<b>{count}</b>}</span>Корзина</button></nav>
    {cartOpen&&<Dialog title="Мой заказ" onClose={()=>setCartOpen(false)} className="cart-dialog">{basket()}</Dialog>}
    {selected&&<Dialog title={selected.name} onClose={()=>setSelected(null)} className="detail-dialog"><div className={`detail-image ${selected.image}`}><img src={image(selected)} alt={selected.name}/></div><span className="weight">{selected.weight} · Демонстрационное блюдо</span><p className="detail-description">{selected.description}</p><p className="fine">Состав, пищевая ценность и аллергены появятся после подключения настоящего меню.</p><button className="primary full" onClick={()=>{add(selected);setSelected(null);}}>Добавить в корзину <strong>{money(selected.price)}</strong></button></Dialog>}
    <div className={`toast ${toast?'visible':''}`} role="status" aria-live="polite">{toast&&<><Check size={18}/>{toast}</>}</div>
  </div>;
}
