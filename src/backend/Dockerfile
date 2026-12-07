# Backend Build
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
# Спочатку лише csproj — щоб шар restore кешувався окремо від зміни коду
COPY ["KhduSouvenirShop.API.csproj", "./"]
RUN dotnet restore "./KhduSouvenirShop.API.csproj"
COPY . .
RUN dotnet build "KhduSouvenirShop.API.csproj" -c Release -o /app/build --no-restore

FROM build AS publish
# UseAppHost=false — не генеруємо нативний apphost (запуск через `dotnet <dll>`)
RUN dotnet publish "KhduSouvenirShop.API.csproj" -c Release -o /app/publish --no-restore -p:UseAppHost=false

# Runtime
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
# Копіюємо одразу з власником app, щоб застосунок міг писати у wwwroot/images (завантажені зображення)
COPY --from=publish --chown=app:app /app/publish .
# Каталог логів Serilog (logs/log-.txt) — створюємо доступним для запису non-root користувачу
RUN mkdir -p /app/logs && chown app:app /app/logs
# Запуск від непривілейованого користувача (присутній в образі aspnet)
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "KhduSouvenirShop.API.dll"]
