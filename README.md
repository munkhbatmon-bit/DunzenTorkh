# Дүнзэн торх: Facebook пост товлох систем

Постыг pull request-ээр бэлдэж, та шалгаад merge хийхэд Facebook хуудсанд товлогдоно.

## Яаж ажилладаг вэ

1. `posts/ӨДӨР-нэр/` хавтсанд зураг, `caption.txt`, `post.json` орно.
2. Pull request дээр үнэ, утас, файлыг автоматаар шалгана.
3. `post.json` дахь `"status": "draft"`-ыг `"ready"` болгоод merge хийнэ. **Энэ нь таны зөвшөөрөл.**
4. GitHub Actions постыг Facebook дээр товлоно. 29 хоногоос хол бол өдөр бүр шалгаж, болохоор нь товлоно.
5. Үр дүн `result.json`-д бичигдэнэ. Тэр файл байвал пост дахин илгээгдэхгүй.

Үнэ зөвхөн `data/une-ЖИЛ.json`-оос авагдана. Тэнд байхгүй дүн тайлбарт орвол шалгалт зогсооно. **Зураг, видео доторх үнийг систем уншиж чадахгүй, та өөрөө шалгана.**

## Нэг удаагийн тохиргоо

Токен бол нууц үгтэй адил. Чат, файл, зурагт бүү оруул.

### 1. Meta апп
1. Хуудасны админ эрхээрээ developers.facebook.com/apps руу орж **Create App** дарна.
2. **Manage everything on your Page** гэсэн сонголтыг авна.
3. `pages_show_list`, `pages_read_engagement`, `pages_manage_posts` эрхийг нэмнэ.
4. App settings дээр Privacy Policy URL зэрэг шаардсан талбарыг бөглөнө.

### 2. Хуудасны токен
1. **Graph API Explorer** дээр аппаа сонгож, **User Token** авна. Дээрх гурван эрхийг нэмж, зөвхөн Дүнзэн торхны хуудсыг сонгоно.
2. **Access Token Debugger** дээр уг токенийг тавьж **Extend Access Token** дарна.
3. Уртасгасан токеноо Explorer-т тавиад `me/accounts?fields=id,name,access_token` гэж дуудна.
4. Дүнзэн торхны `id` болон `access_token`-ийг авна. Энэ `access_token` нь хуудасны токен.

### 3. GitHub
Settings → Secrets and variables → Actions:
- **Secrets:** `FB_PAGE_TOKEN` = хуудасны токен
- **Variables:** `FB_PAGE_ID` = хуудасны id

### 4. Туршилт
1. Actions → **Facebook-д товлох** → Run workflow → `token`. Хуудасны нэр гарвал зөв.
2. Нэг постыг `ready` болгож merge хийгээд Business Suite-ийн Planner дээр шалгана.
3. Аппаа **Live** болгоно (Publish). Development горимд орсон постыг бусад хүн харахгүй. Live болгохоос өмнө туршилтын постоо устгана.

## Пост нэмэх

```json
{
  "status": "draft",
  "publish_at": "2027-01-12T20:00:00+08:00",
  "type": "photos",
  "media": ["1.jpg", "2.jpg"]
}
```

`+08:00` нь Улаанбаатарын цаг. `type`: `photos` (1–10 зураг) эсвэл `video` (нэг mp4).

```powershell
npm run check     # шалгах
npm run preview   # постуудыг унших
npm test          # системийн тест
```

## Асуудал гарвал

- **«дутуу тасарсан»**: Planner дээр пост байгаа эсэхийг хар. Байвал `result.json`-д `"status": "scheduled"` гэж бич. Байхгүй бол `result.json`-ийг устга.
- **«хугацаа өнгөрсөн»**: `publish_at`-ыг шинэчил.
- **Товлосон постоо өөрчлөх, цуцлах**: Business Suite-ийн Planner дээр хийнэ. Энд засвал Facebook дээрх нь өөрчлөгдөхгүй.
- **Токен хүчингүй**: 2-р алхмыг давтаж, `FB_PAGE_TOKEN`-ийг солино.
