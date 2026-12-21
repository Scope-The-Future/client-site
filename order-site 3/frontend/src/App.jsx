import {useEffect, useRef, useState} from 'react';
import {ShoppingBag, Search, X, Plus, Minus, MapPin, Clock3, UtensilsCrossed, ReceiptText, ChevronRight, Check, Menu as MenuIcon, Heart, RefreshCw, Sandwich, CupSoda, IceCreamBowl, Cookie} from 'lucide-react';

const money = value => new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
function CategorySymbol({id}) { const Icon={burgers:Sandwich,snacks:Cookie,drinks:CupSoda,desserts:IceCreamBowl}[id]||UtensilsCrossed; return <Icon size={19} strokeWidth={1.6}/>; }
const statusNames = {new:'Создан', sent_to_kitchen:'Передан на кухню', cooking:'Готовится', ready:'Готов', served:'Выдан', closed:'Завершён', cancelled:'Отменён', closed_cancelled:'Отменён'};
const finished = status => ['closed','cancelled','closed_cancelled'].includes(status);
const paymentNames = {pending:'Ожидает оплаты',failed:'Ошибка оплаты',paid:'Оплачен',refund_pending:'Возврат обрабатывается',refunded:'Средства возвращены'};
const formatDate = value => { const date=new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('ru-RU'); };
const image = item => item.image_url || '/food/burger.svg';
const authHeaders = () => { const token = sessionStorage.getItem('access_token'); return token ? {Authorization:`Bearer ${token}`} : {}; };
const adaptOrder = o => ({...o, label:o.id.slice(0,8), items:o.items.map(i=>({...i,product_id:i.dish_id}))});

function Quantity({value, onChange, name}) {
  return <div className="quantity"><button aria-label={`Убрать одну порцию: ${name}`} onClick={()=>onChange(value-1)}><Minus size={16}/></button><span aria-live="polite">{value}</span><button aria-label={`Добавить одну порцию: ${name}`} disabled={value>=20} onClick={()=>onChange(value+1)}><Plus size={16}/></button></div>;
}
function Dialog({title, onClose, children, className=''}) {
  const ref = useRef(null);
  useEffect(()=>{const node=ref.current; node.showModal(); return ()=>node.close();},[]);
  return <dialog ref={ref} className={className} onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose();}}><div className="dialog-inner"><div className="dialog-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Закрыть"><X/></button></div>{children}</div></dialog>;
}
export default function App() {
  const [points,setPoints]=useState([]), [point,setPoint]=useState('');
  const [catalog,setCatalog]=useState(null), [orders,setOrders]=useState([]);
  const [loading,setLoading]=useState(true), [error,setError]=useState(''), [attempt,setAttempt]=useState(0);
  const [category,setCategory]=useState('all'), [query,setQuery]=useState(''), [view,setView]=useState('menu');
  const [cart,setCart]=useState({}), [cartOpen,setCartOpen]=useState(false), [selected,setSelected]=useState(null);
  const [favorites,setFavorites]=useState([]), [toast,setToast]=useState(''), [orderFilter,setOrderFilter]=useState('all');
  const [loginOpen,setLoginOpen]=useState(false), [loginName,setLoginName]=useState(''), [password,setPassword]=useState(''), [loginError,setLoginError]=useState(''), [loggingIn,setLoggingIn]=useState(false), [authenticated,setAuthenticated]=useState(Boolean(sessionStorage.getItem('access_token')));
  const [registering,setRegistering]=useState(false), [confirmation,setConfirmation]=useState('');
  const [ordersError,setOrdersError]=useState(''), [ordersLoading,setOrdersLoading]=useState(false), [submitting,setSubmitting]=useState(false);
  const toastTimer=useRef(null), pendingOrder=useRef(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/site/points',{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error();return r.json();}).then(data=>{const list=data.points||[];setPoints(list);if(list.length===1)setPoint(list[0].id);}).catch(e=>{if(e.name!=='AbortError')setError('Не удалось загрузить список ресторанов.');}).finally(()=>setLoading(false));
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!point){setLoading(false);return;}
    let cancelled=false; const controller=new AbortController(); setLoading(true); setError('');
    const timeout=setTimeout(()=>controller.abort(),15000);
    async function load(){try{
      const response=await fetch(`/api/site/menu?point_id=${encodeURIComponent(point)}`,{signal:controller.signal});
      if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(typeof body.detail==='string'?body.detail:'Не удалось загрузить меню ресторана.');}
      const menu=await response.json();
      const products=(menu.items||[]).filter(p=>p.is_available!==false && p.can_deliver!==false && !p.stop_list).map(p=>({id:p.dish_id,name:p.name||p.title||'Блюдо',description:p.description||'',price:Number(p.local_price??p.base_price??p.price??0),category_id:String(p.category_id||p.categoryId||p.category?.id||(typeof p.category==='string'?p.category:'other')),category_name:p.category_name||p.categoryName||p.category?.name||((typeof p.category==='string')?p.category:'')||'Другое',image_url:p.image_url,weight:p.weight||''}));
      const categories=[...new Map(products.map(p=>[p.category_id,{id:p.category_id,name:p.category_name}])).values()];
      if(!cancelled)setCatalog({products,categories,acceptsOrders:menu.accepts_online_orders!==false,offline:!!menu.offline});


    }catch(err){if(!cancelled)setError(err.message || 'Не удалось загрузить меню ресторана.');}
    finally{clearTimeout(timeout);if(!cancelled)setLoading(false);}}
    load();return ()=>{cancelled=true;clearTimeout(timeout);controller.abort();};
  },[attempt,point]);
  useEffect(()=>{
    if(view!=='orders')return;
    if(!sessionStorage.getItem('access_token')){setOrders([]);setOrdersError('Войдите в аккаунт, чтобы увидеть свои заказы.');return;}
    const controller=new AbortController();setOrdersLoading(true);setOrdersError('');
    async function loadOrders(){try{
      const response=await fetch('/api/site/orders',{signal:controller.signal,headers:authHeaders()});
      if(!response.ok){if(response.status===401){sessionStorage.removeItem('access_token');setAuthenticated(false);}throw new Error(response.status===401?'Сессия истекла. Войдите в аккаунт заново.':'Не удалось загрузить заказы.');}
      const data=await response.json();setOrders((data.orders||[]).map(adaptOrder));
    }catch(error){if(error.name!=='AbortError')setOrdersError(error.message);}finally{if(!controller.signal.aborted)setOrdersLoading(false);}}
    loadOrders();return ()=>controller.abort();
  },[view,attempt]);
  useEffect(()=>()=>clearTimeout(toastTimer.current),[]);
  function notify(message){setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3500);}
  const products=catalog?.products||[];
  const cartItems=products.filter(p=>cart[p.id]>0);
  const count=Object.values(cart).reduce((a,b)=>a+b,0);
  const total=cartItems.reduce((sum,p)=>sum+p.price*cart[p.id],0);
  const visible=products.filter(p=>(category==='all'||category===p.category_id)&&(p.name+' '+p.description).toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru').trim()));
  function quantity(id,value){pendingOrder.current=null;setCart(previous=>{const next={...previous};if(value<=0)delete next[id];else next[id]=Math.min(20,value);return next;});}
  function add(item){pendingOrder.current=null;setCart(previous=>({...previous,[item.id]:Math.min(20,(previous[item.id]||0)+1)}));notify(`${item.name} в корзине`);}
  function favorite(id){setFavorites(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
  async function checkout(){if(!count)return;
    if(!sessionStorage.getItem('access_token')){setLoginOpen(true);return;}
    if(submitting)return;
    const key=pendingOrder.current||crypto.randomUUID();pendingOrder.current=key;setSubmitting(true);
    try {
      const response=await fetch('/api/site/orders',{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({point_id:point,items:cartItems.map(p=>({dish_id:p.id,quantity:cart[p.id]}))})});
      if(!response.ok){const data=await response.json();if(response.status===401){sessionStorage.removeItem('access_token');setAuthenticated(false);setLoginOpen(true);}throw new Error(data.message||data.detail||'Не удалось создать заказ');}
      const order=adaptOrder(await response.json());pendingOrder.current=null;setOrders(old=>[order,...old]);setCart({});setCartOpen(false);setView('orders');setOrderFilter('all');notify('Заказ создан');
    }catch(error){notify(error.message);}finally{setSubmitting(false);}
  }
  async function signIn(event){
    event.preventDefault();setLoggingIn(true);setLoginError('');
    try {if(registering){if(password!==confirmation)throw new Error('Пароли не совпадают');const reg=await fetch('/api/site/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:loginName,password})});const result=await reg.json();if(!reg.ok)throw new Error(typeof result.detail==='string'?result.detail:'Проверьте логин и пароль');setRegistering(false);}
      const response=await fetch('/api/site/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:loginName,password})});
      const data=await response.json();if(!response.ok)throw new Error(data.detail||data.message||'Не удалось войти');
      sessionStorage.setItem('access_token',data.access_token);setAuthenticated(true);setPassword('');setConfirmation('');setRegistering(false);setLoginOpen(false);setAttempt(a=>a+1);
    } catch(error){setLoginError(error.message);}finally{setLoggingIn(false);}
  }
  function signOut(){sessionStorage.removeItem('access_token');setAuthenticated(false);setOrders([]);setAttempt(a=>a+1);notify('Вы вышли из аккаунта');}
  function repeat(order){pendingOrder.current=null;const next={};for(const line of order.items){if(products.some(p=>p.id===line.product_id))next[line.product_id]=Math.min(20,line.quantity);}setCart(next);setCartOpen(true);}
  const history=orders.filter(order=>orderFilter==='all'||(orderFilter==='active'?!finished(order.status):finished(order.status)));
  function basket(){return <><div className="basket-subtitle"><span className="tiny-dot"/> Ресторан</div>{cartItems.length?<><div className="basket-lines">{cartItems.map(p=><div className="basket-line" key={p.id}><img src={image(p)} alt=""/><div><strong>{p.name}</strong><span>{money(p.price)}</span><Quantity name={p.name} value={cart[p.id]} onChange={v=>quantity(p.id,v)}/></div><button className="remove" aria-label={`Удалить ${p.name}`} onClick={()=>quantity(p.id,0)}><X size={15}/></button></div>)}</div><div className="basket-total"><span>Итого</span><strong>{money(total)}</strong></div><button className="primary full" onClick={checkout} disabled={submitting||!catalog?.acceptsOrders}>{submitting?'Отправляем…':catalog?.acceptsOrders?'Оформить заказ':'Заказы временно недоступны'} <ChevronRight size={18}/></button><p className="fine">Заказ будет передан в сервис заказов.</p></>:<div className="empty-cart"><div className="empty-bag"><ShoppingBag size={36} strokeWidth={1.3}/></div><h3>Здесь будет вкусно</h3><p>Добавьте что-нибудь из меню.<br/>Выберите блюда из меню.</p></div>}</>;}
  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#menu" onClick={e=>{e.preventDefault();setView('menu');}} aria-label="Есть! — меню"><span className="brand-symbol"><UtensilsCrossed size={24}/></span>есть<span className="brand-dot">!</span></a><span className="brand-caption">хороший повод поесть</span><label>Ресторан <select value={point} disabled={submitting} onChange={e=>{setPoint(e.target.value);setCart({});setCatalog(null);pendingOrder.current=null;}}><option value="">Выберите ресторан</option>{points.map(p=><option key={p.id} value={p.id}>Ресторан {p.id}{p.is_online?'':' (не в сети)'}</option>)}</select></label><nav className="topnav" aria-label="Основная навигация"><button className={view==='menu'?'active':''} onClick={()=>setView('menu')}>Меню</button><button className={view==='orders'?'active':''} onClick={()=>setView('orders')}>Мои заказы</button></nav><button className="secondary" onClick={()=>authenticated?signOut():setLoginOpen(true)}>{authenticated?'Выйти':'Войти'}</button><button className="header-cart" onClick={()=>setCartOpen(true)} aria-label={`Корзина, товаров: ${count}`}><ShoppingBag size={19}/><span>{count?money(total):'Корзина'}</span><b>{count}</b></button></header>
    <div className="location-bar"><MapPin size={16}/><span>Ресторан</span><span className="divider"/>Самовывоз <span className="location-note">Адрес и способ получения уточняются</span></div>
    <main className="page"><div className="content">
      {view==='menu'?<>
        <section className="hero"><div className="hero-copy"><span className="eyebrow">ТВОЙ ВКУСНЫЙ ПЕРЕРЫВ</span><h1>Хороший день<br/>начинается с <em>«есть!»</em></h1><p>Любимые бургеры, хрустящие снеки<br/>и что-нибудь прохладное. Соберём?</p><button className="hero-button" onClick={()=>{setCategory('all');document.getElementById('catalog')?.scrollIntoView({behavior:'smooth',block:'start'});}}>Выбрать блюдо <ChevronRight size={18}/></button></div><div className="hero-art" aria-hidden="true"><div className="hero-circle"/><img className="hero-fries" src="/food/fries.svg" alt=""/><img className="hero-burger" src="/food/double.svg" alt=""/><span className="hero-sticker">Вкусно<br/>быть собой</span><span className="spark one">✳</span><span className="spark two">✦</span></div></section>
        <section className="menu-section" id="catalog"><div className="section-heading"><div><span className="eyebrow muted">ЧТО БУДЕМ ЕСТЬ?</span><h2>Наше меню <span>{products.length||'—'}</span></h2></div><label className="search"><Search size={19}/><input aria-label="Поиск блюда" placeholder="Найти что-нибудь вкусное" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Очистить поиск" onClick={()=>setQuery('')}><X size={16}/></button>}</label></div>
          <nav className="categories" aria-label="Категории меню"><button className={category==='all'?'selected':''} aria-pressed={category==='all'} onClick={()=>setCategory('all')}><span>✦</span>Всё меню</button>{(catalog?.categories||[]).map(c=><button key={c.id} aria-pressed={category===c.id} className={category===c.id?'selected':''} onClick={()=>setCategory(c.id)}><span aria-hidden="true"><CategorySymbol id={c.id}/></span>{c.name}</button>)}</nav>
          <p className="menu-note">{catalog?.offline?'Ресторан не в сети — показано сохранённое меню, заказы недоступны.':'Меню выбранного ресторана.'}</p>
          {!point&&!loading&&!error?<div className="state"><h3>{points.length?'Выберите ресторан':'Нет ресторанов с загруженным меню'}</h3></div>:loading?<div className="product-grid" aria-label="Загрузка меню" aria-busy="true">{Array.from({length:6},(_,i)=><div className="skeleton" key={i}/>)}</div>:error?<div className="state"><h3>Меню пока недоступно</h3><p>{error}</p><button className="primary" onClick={()=>setAttempt(a=>a+1)}><RefreshCw size={17}/>Повторить</button></div>:visible.length?<div className="product-grid">{visible.map(p=><article className="product" key={p.id}><div className={`product-visual ${p.image}`}>{p.badge&&<span className="product-badge">{p.badge}</span>}<button className={`favorite ${favorites.includes(p.id)?'is-favorite':''}`} onClick={()=>favorite(p.id)} aria-label={`${favorites.includes(p.id)?'Убрать из':'Добавить в'} избранное: ${p.name}`} aria-pressed={favorites.includes(p.id)}><Heart size={18} fill={favorites.includes(p.id)?'currentColor':'none'}/></button><button className="product-open" onClick={()=>setSelected(p)} aria-label={`Подробнее: ${p.name}`}><img src={image(p)} alt={p.name}/></button></div><div className="product-body"><span className="weight">{p.weight}</span><button className="product-title" onClick={()=>setSelected(p)}>{p.name}</button><p>{p.description}</p><div className="product-bottom"><strong>{money(p.price)}</strong>{cart[p.id]?<Quantity name={p.name} value={cart[p.id]} onChange={v=>quantity(p.id,v)}/>:<button className="add" onClick={()=>add(p)} aria-label={`Добавить ${p.name} в корзину`}><Plus size={19}/><span>Добавить</span></button>}</div></div></article>)}</div>:<div className="state"><Search size={30}/><h3>Такого блюда пока нет</h3><p>Попробуйте другое название или категорию.</p><button className="text-button" onClick={()=>{setQuery('');setCategory('all');}}>Показать всё меню</button></div>}
        </section>
      </>:<section className="orders-section"><span className="eyebrow muted">ВСЁ В ОДНОМ МЕСТЕ</span><h1>Мои заказы</h1><p className="orders-intro">Вкусные планы и маленькая история ваших перерывов.</p><div className="notice"><ReceiptText size={20}/><span>Заказы вашего аккаунта.</span></div><div className="order-filters">{[['all','Все'],['active','Активные'],['completed','Завершённые']].map(([id,label])=><button key={id} className={orderFilter===id?'selected':''} onClick={()=>setOrderFilter(id)}>{label}</button>)}</div>{ordersLoading?<p>Загружаем заказы…</p>:ordersError?<div className="state"><p>{ordersError}</p><button className="primary" onClick={()=>setAttempt(a=>a+1)}>Повторить</button></div>:history.length?history.map(order=>{const lines=order.items.map(i=>({...i,product:products.find(p=>p.id===i.product_id)||{name:`Блюдо ${i.product_id}`,image_url:null}}));return <article className="order-card" key={order.id}><div className="order-head"><div><h3>Заказ № {order.label}</h3><span>{formatDate(order.created_at)}</span></div><span className={`status ${order.status}`}>{finished(order.status)?<Check size={15}/>:<Clock3 size={15}/>} {statusNames[order.status]||order.status}</span><small>{paymentNames[order.payment_status]||order.payment_status}</small></div><div className="order-items">{lines.map(line=><div key={line.product_id}><img src={image(line.product)} alt=""/><span>{line.product.name}<small>{line.quantity} шт.</small></span><strong>{money(line.line_total)}</strong></div>)}</div><div className="order-footer"><strong>{money(order.total)}</strong><button className="secondary" onClick={()=>repeat(order)}>Повторить в корзине</button></div></article>;}):<div className="state"><ReceiptText size={32}/><h3>Здесь пока пусто</h3><p>Самое время заглянуть в меню.</p><button className="primary" onClick={()=>setView('menu')}>Открыть меню</button></div>}</section>}
      <footer className="footer"><span className="footer-brand">есть!</span><p>Еда, которая делает день.</p><small>Меню и заказы</small></footer>
    </div><aside className="basket"><div className="basket-heading"><h2>Мой заказ</h2><span>{count}</span></div>{basket()}<div className="basket-tip"><span>✳</span><p>Маленький перерыв.<br/><strong>Большое удовольствие.</strong></p></div></aside></main>
    <nav className="mobile-nav" aria-label="Навигация на телефоне"><button className={view==='menu'?'active':''} onClick={()=>setView('menu')}><MenuIcon size={22}/>Меню</button><button className={view==='orders'?'active':''} onClick={()=>setView('orders')}><ReceiptText size={22}/>Заказы</button><button onClick={()=>setCartOpen(true)}><span className="mobile-cart-icon"><ShoppingBag size={22}/>{count>0&&<b>{count}</b>}</span>Корзина</button></nav>
    {loginOpen&&<Dialog title={registering?'Регистрация':'Вход в аккаунт'} onClose={()=>{setLoginOpen(false);setPassword('');setConfirmation('');setLoginError('');}}><form onSubmit={signIn} className="login-form"><label>Логин<input autoComplete="username" minLength={3} maxLength={254} required value={loginName} onChange={e=>setLoginName(e.target.value)}/></label><label>Пароль<input type="password" autoComplete={registering?'new-password':'current-password'} minLength={registering?12:undefined} maxLength={256} required value={password} onChange={e=>setPassword(e.target.value)}/></label>{registering&&<label>Повторите пароль<input type="password" autoComplete="new-password" minLength={12} maxLength={256} required value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>}{registering&&<p className="fine">Пароль — не менее 12 символов.</p>}{loginError&&<p role="alert">{loginError}</p>}<button className="primary full" disabled={loggingIn}>{loggingIn?'Подождите…':registering?'Зарегистрироваться':'Войти'}</button><button type="button" className="text-button" onClick={()=>{setRegistering(!registering);setLoginError('');setPassword('');setConfirmation('');}}>{registering?'Уже есть аккаунт? Войти':'Нет аккаунта? Зарегистрироваться'}</button></form></Dialog>}
    {cartOpen&&<Dialog title="Мой заказ" onClose={()=>setCartOpen(false)} className="cart-dialog">{basket()}</Dialog>}
    {selected&&<Dialog title={selected.name} onClose={()=>setSelected(null)} className="detail-dialog"><div className={`detail-image ${selected.image}`}><img src={image(selected)} alt={selected.name}/></div><span className="weight">{selected.weight}</span><p className="detail-description">{selected.description}</p><p className="fine">Состав и сведения об аллергенах уточняйте в ресторане.</p><button className="primary full" onClick={()=>{add(selected);setSelected(null);}}>Добавить в корзину <strong>{money(selected.price)}</strong></button></Dialog>}
    <div className={`toast ${toast?'visible':''}`} role="status" aria-live="polite">{toast&&<><Check size={18}/>{toast}</>}</div>
  </div>;
}
