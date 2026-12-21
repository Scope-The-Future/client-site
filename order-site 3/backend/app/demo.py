"""Read-only demo catalog for the first customer UI; not a production order API."""
from typing import Optional
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix='/api/demo', tags=['demo'])


class Category(BaseModel):
    id: str
    name: str


class Product(BaseModel):
    id: str
    category_id: str
    name: str
    description: str
    price: int
    weight: str
    image: str
    badge: Optional[str] = None


class Menu(BaseModel):
    demo: bool = True
    categories: list[Category]
    products: list[Product]


PRODUCTS = [
    Product(id='classic', category_id='burgers', name='Классик бургер', description='Говядина, чеддер, свежие овощи и наш фирменный соус.', price=249, weight='210 г', image='burger', badge='Хит'),
    Product(id='double', category_id='burgers', name='Двойной чиз', description='Две сочные котлеты, двойной чеддер и маринованные огурчики.', price=349, weight='290 г', image='double', badge='Попробуй'),
    Product(id='chicken', category_id='burgers', name='Чикен кранч', description='Хрустящее куриное филе, салат и нежный соус.', price=229, weight='195 г', image='chicken'),
    Product(id='fries', category_id='snacks', name='Картофель фри', description='Золотистый картофель с хрустящей корочкой.', price=129, weight='120 г', image='fries', badge='К любому бургеру'),
    Product(id='nuggets', category_id='snacks', name='Наггетсы, 6 шт.', description='Нежное куриное филе в золотистой панировке.', price=189, weight='135 г', image='nuggets'),
    Product(id='rings', category_id='snacks', name='Луковые кольца', description='Сладкий лук в лёгком хрустящем кляре.', price=149, weight='110 г', image='rings'),
    Product(id='lemonade', category_id='drinks', name='Лимонад цитрус', description='Лимон, апельсин и освежающие пузырьки.', price=159, weight='400 мл', image='lemonade', badge='Освежает'),
    Product(id='coffee', category_id='drinks', name='Капучино', description='Эспрессо и молоко с воздушной пенкой.', price=179, weight='300 мл', image='coffee'),
    Product(id='shake', category_id='desserts', name='Клубничный шейк', description='Нежный молочный коктейль с клубникой.', price=199, weight='300 мл', image='shake'),
    Product(id='icecream', category_id='desserts', name='Ванильное мороженое', description='Мягкое ванильное мороженое в вафельном рожке.', price=99, weight='90 г', image='icecream'),
]


@router.get('/menu', response_model=Menu)
def menu() -> Menu:
    return Menu(categories=[Category(id=key, name=name) for key, name in
                [('burgers', 'Бургеры'), ('snacks', 'Снеки'), ('drinks', 'Напитки'), ('desserts', 'Десерты')]], products=PRODUCTS)


class OrderLine(BaseModel):
    product_id: str
    quantity: int


class DemoOrder(BaseModel):
    id: str
    label: str
    status: str
    created_at: str
    items: list[OrderLine]


@router.get('/orders', response_model=list[DemoOrder])
def orders() -> list[DemoOrder]:
    return [DemoOrder(id='demo-1042', label='1042', status='preparing', created_at='Пример активного заказа',
                      items=[OrderLine(product_id='classic', quantity=1), OrderLine(product_id='fries', quantity=1)]),
            DemoOrder(id='demo-1038', label='1038', status='completed', created_at='Пример прошлого заказа',
                      items=[OrderLine(product_id='chicken', quantity=1), OrderLine(product_id='lemonade', quantity=1)])]
