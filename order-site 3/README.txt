Сайт подключается к сервисам cloud-platform через FastAPI-посредник и nginx из infra.
Для развёртывания нужны ветки order-service и restaurant-menu-service из PR #14 и #20 cloud-platform, а также ветка подключения в infra.

Переменные FastAPI:
POINT_ID — UUID ресторана, который уже прислал меню.
GATEWAY_INTERNAL_TOKEN — внутренний токен сервисов; хранить только на сервере.
MENU_SERVICE_URL — адрес restaurant-menu-service, по умолчанию http://restaurant-menu-service:8000.
ORDER_SERVICE_URL — адрес order-service, по умолчанию http://order-service:8000.

Пользовательские заказы требуют JWT от identity-service. До появления формы входа токен должен быть записан приложением авторизации в sessionStorage браузера под ключом access_token. Без токена меню отображается, оформление заказа недоступно. Успешное создание заказа не означает оплату или передачу на кухню.
