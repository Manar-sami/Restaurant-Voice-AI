-- MySQL dump 10.13  Distrib 9.4.0, for Win64 (x86_64)
--
-- Host: restaurant-voice-ai-6csm1z.db.enzonic.com    Database: main
-- ------------------------------------------------------
-- Server version	8.4.0-enzonic

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `admin`
--

DROP TABLE IF EXISTS `admin`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `admin` (
  `id` int NOT NULL,
  `email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `password` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admin`
--

LOCK TABLES `admin` WRITE;
/*!40000 ALTER TABLE `admin` DISABLE KEYS */;
INSERT INTO `admin` VALUES (1,'admin@alsham.com','Dania123');
/*!40000 ALTER TABLE `admin` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cart_items`
--

DROP TABLE IF EXISTS `cart_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cart_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `menu_item_id` int NOT NULL,
  `quantity` int NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `selected_variant` json DEFAULT NULL,
  `selected_modifiers` json DEFAULT NULL,
  `unit_price` decimal(10,2) NOT NULL DEFAULT '0.00',
  `configuration_key` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'default',
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_user_menu_config` (`user_id`,`menu_item_id`,`configuration_key`),
  KEY `menu_item_id` (`menu_item_id`),
  KEY `idx_user` (`user_id`),
  CONSTRAINT `cart_items_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `cart_items_ibfk_2` FOREIGN KEY (`menu_item_id`) REFERENCES `menu` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cart_items`
--

LOCK TABLES `cart_items` WRITE;
/*!40000 ALTER TABLE `cart_items` DISABLE KEYS */;
INSERT INTO `cart_items` VALUES (1,1,4,1,'2026-11-28 17:26:57','2026-11-28 17:26:57','null','[]',30.00,'59753c7dd48dfb1af9f867f2e97d97615886fb100038fe447046dd7d0364cb6d'),(2,5,4,1,'2026-11-28 18:54:24','2026-11-28 18:54:24','null','[]',30.00,'59753c7dd48dfb1af9f867f2e97d97615886fb100038fe447046dd7d0364cb6d');
/*!40000 ALTER TABLE `cart_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `image` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `bg_color` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '#fdfaf3',
  `bg_image` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `sort_order` int DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`),
  KEY `idx_sort` (`sort_order`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES (1,'برغر','','#4f4840','','برغر طازج بأيدي طهاة خبراء',1,'2026-10-13 13:53:41'),(2,'بيتزا','','#fff0f0','','بيتزا إيطالية أصيلة',2,'2026-10-13 13:53:41'),(3,'شاورما','','#f0f7ff','','شاورما شرقية محضّرة يومياً',3,'2026-10-13 13:53:41'),(4,'مقبلات','','#f5f0e6','','مقبلات شرقية تقليدية',4,'2026-10-13 13:53:41'),(5,'سلطات','','#f0fff4','','سلطات طازجة يومياً',5,'2026-10-13 13:53:41'),(6,'مشروبات','','#f5f0ff','','مشروبات ساخنة وباردة',6,'2026-10-13 13:53:41'),(7,'حلويات','','#fff5f5','','حلويات شرقية وغربية',7,'2026-10-13 13:53:41'),(8,'مشاوي','','#575247','','مشاوي طازجه',1,'2026-10-13 16:19:43');
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `contact_messages`
--

DROP TABLE IF EXISTS `contact_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `contact_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `full_name` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `phone` varchar(20) NOT NULL,
  `subject` varchar(50) NOT NULL,
  `message` text NOT NULL,
  `status` enum('new','read','replied') DEFAULT 'new',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `contact_messages`
--

LOCK TABLES `contact_messages` WRITE;
/*!40000 ALTER TABLE `contact_messages` DISABLE KEYS */;
INSERT INTO `contact_messages` VALUES (1,'Manar Dweikat','dweikatmanar@gmail.com','0567000000','feedback','انا جربت مطعمكم وكانت تجربه رائعه من تعامل وسرعه في التوصيل اشكركم','new','2026-11-20 14:01:10'),(2,'محمد','mhammed@gmail.com','0567070911','inquiry','هل يوجد عندكم كرسبي','new','2026-11-20 14:15:59'),(3,'علي محمد','ali124@gmail.com','0527070913','other','يتمنى منكم  يكون التوصيل اسرع لانه وصلني الاكل بارد','new','2026-11-20 14:19:40'),(4,'Manar Sami','samimanar000@gmail.com','0567070910','feedback','بجي احكيلكم  انه كثير زاكي الاكل','new','2026-11-28 18:55:11');
/*!40000 ALTER TABLE `contact_messages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `knowledge`
--

DROP TABLE IF EXISTS `knowledge`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `knowledge` (
  `id` int NOT NULL AUTO_INCREMENT,
  `question` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `answer` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'عام',
  `sort_order` int DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `knowledge`
--

LOCK TABLES `knowledge` WRITE;
/*!40000 ALTER TABLE `knowledge` DISABLE KEYS */;
INSERT INTO `knowledge` VALUES (1,'مدة التوصيل','التوصيل عادة من 30 إلى 45 دقيقة حسب المنطقة.','توصيل',1,'2026-10-13 13:53:41'),(2,'مناطق التوصيل','نوصّل لرام الله والبيرة وبيتونيا والمناطق المجاورة.','توصيل',2,'2026-10-13 13:53:41'),(3,'رسوم التوصيل','رسوم التوصيل 10 شيكل لجميع المناطق.','توصيل',3,'2026-10-13 13:53:41'),(4,'الحد الأدنى للطلب','الحد الأدنى للطلب 30 شيكل.','توصيل',4,'2026-10-13 13:53:41'),(5,'طرق الدفع','بنقبل نقداً عند التسليم، أو بطاقة عند الاستلام.','دفع',5,'2026-10-13 13:53:41'),(6,'أوقات العمل','نفتح يومياً من الساعة 10 صباحاً حتى 12 منتصف الليل.','عام',6,'2026-10-13 13:53:41'),(7,'الأكل الحلال','كل مكوناتنا حلال 100%.','عام',7,'2026-10-13 13:53:41'),(8,'العروض الحالية','عرض العائلة: 4 برغر + بطاطا كبيرة + 4 مشروبات بـ 90 شيكل.','عروض',8,'2026-10-13 13:53:41'),(9,'الأصناف النباتية','عندنا برغر نباتي، بيتزا مارغريتا، بيتزا خضار، فلافل، حمص، تبولة، فتوش.','عام',9,'2026-10-13 13:53:41'),(10,'الأصناف الحارة','عندنا برغر دجاج حار، وبيتزا مع فلفل حار (إضافة اختيارية).','عام',10,'2026-10-13 13:53:41');
/*!40000 ALTER TABLE `knowledge` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `menu`
--

DROP TABLE IF EXISTS `menu`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `menu` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `category` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `available` tinyint(1) DEFAULT '1',
  `image` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `variants` json DEFAULT NULL,
  `modifiers` json DEFAULT NULL,
  `allergens` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `is_spicy` tinyint(1) DEFAULT '0',
  `is_vegetarian` tinyint(1) DEFAULT '0',
  `sort_order` int DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category`),
  KEY `idx_available` (`available`),
  KEY `idx_sort` (`sort_order`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `menu`
--

LOCK TABLES `menu` WRITE;
/*!40000 ALTER TABLE `menu` DISABLE KEYS */;
INSERT INTO `menu` VALUES (1,'برغر لحم',25.00,'برغر','لحم بقري طازج مع جبنة شيدر وخضار',1,'/uploads/1792604328588-499103.jpg','[{\"name\": \"عادي\", \"priceDelta\": 0}, {\"name\": \"دبل\", \"priceDelta\": 12}, {\"name\": \"مع بطاطا\", \"priceDelta\": 8}]','[{\"name\": \"جبنة إضافية\", \"price\": 3}, {\"name\": \"بصل\", \"price\": 0}, {\"name\": \"مخلل\", \"price\": 0}]','جلوتين، حليب',0,0,1,'2026-10-13 13:53:41'),(2,'برغر دجاج',22.00,'برغر','صدر دجاج مشوي مع صوص الثوم',1,'','[{\"name\": \"عادي\", \"priceDelta\": 0}, {\"name\": \"حار\", \"priceDelta\": 0}, {\"name\": \"مع بطاطا\", \"priceDelta\": 8}]','[{\"name\": \"جبنة إضافية\", \"price\": 3}, {\"name\": \"بصل\", \"price\": 0}, {\"name\": \"مخلل\", \"price\": 0}]','جلوتين',1,0,2,'2026-10-13 13:53:41'),(3,'برغر نباتي',20.00,'برغر','قرص نباتي مع خضار طازجة',1,'','[]','[]','جلوتين',0,1,3,'2026-10-13 13:53:41'),(4,'بيتزا مارغريتا',30.00,'بيتزا','صلصة طماطم وموزاريلا',1,'/uploads/1792604464766-729885.jfif','[{\"name\": \"صغير\", \"priceDelta\": -8}, {\"name\": \"وسط\", \"priceDelta\": 0}, {\"name\": \"كبير\", \"priceDelta\": 12}]','[{\"name\": \"جبنة إضافية\", \"price\": 5}, {\"name\": \"زيتون\", \"price\": 3}, {\"name\": \"فلفل حار\", \"price\": 2}]','جلوتين، حليب',0,1,1,'2026-10-13 13:53:41'),(5,'بيتزا خضار',35.00,'بيتزا','خضار مشكلة وجبنة',1,'','[{\"name\": \"صغير\", \"priceDelta\": -8}, {\"name\": \"وسط\", \"priceDelta\": 0}, {\"name\": \"كبير\", \"priceDelta\": 12}]','[{\"name\": \"جبنة إضافية\", \"price\": 5}, {\"name\": \"زيتون\", \"price\": 3}]','جلوتين، حليب',0,1,2,'2026-10-13 13:53:41'),(6,'شاورما دجاج',18.00,'شاورما','شاورما دجاج مع ثومية ومخلل',1,'/uploads/1792604513436-710111.jpeg','[{\"name\": \"صاج\", \"priceDelta\": 0}, {\"name\": \"عربي\", \"priceDelta\": 2}, {\"name\": \"صحن\", \"priceDelta\": 10}]','[{\"name\": \"جبنة\", \"price\": 3}, {\"name\": \"بطاطا مقلية\", \"price\": 5}, {\"name\": \"مخلل\", \"price\": 0}]','جلوتين',0,0,1,'2026-10-13 13:53:41'),(7,'شاورما لحم',22.00,'شاورما','شاورما لحم مع طحينة',1,'','[{\"name\": \"صاج\", \"priceDelta\": 0}, {\"name\": \"عربي\", \"priceDelta\": 2}, {\"name\": \"صحن\", \"priceDelta\": 10}]','[{\"name\": \"جبنة\", \"price\": 3}, {\"name\": \"بطاطا مقلية\", \"price\": 5}]','جلوتين',0,0,2,'2026-10-13 13:53:41'),(8,'فلافل',10.00,'مقبلات','فلافل مقلية طازجة مع طحينة',1,'/uploads/1792604672401-300266.jpg','[]','[]','جلوتين',0,1,1,'2026-10-13 13:53:41'),(9,'حمص',12.00,'مقبلات','حمص بالطحينة وزيت الزيتون',1,'','[]','[]','سمسم',0,1,2,'2026-10-13 13:53:41'),(10,'تبولة',15.00,'سلطات','بقدونس وبرغل وليمون',1,'','[]','[]','جلوتين',0,1,1,'2026-10-13 13:53:41'),(11,'فتوش',18.00,'سلطات','خضار مشكلة مع خبز محمص',1,'','[]','[]','جلوتين',0,1,2,'2026-10-13 13:53:41'),(12,'كولا',5.00,'مشروبات','كولا مثلجة',1,'','[{\"name\": \"علبة\", \"priceDelta\": 0}, {\"name\": \"قنينة\", \"priceDelta\": 3}]','[]','',0,1,1,'2026-10-13 13:53:41'),(13,'عصير برتقال',8.00,'مشروبات','عصير برتقال طازج',1,'','[]','[]','',0,1,2,'2026-10-13 13:53:41'),(14,'ماء',3.00,'مشروبات','مياه معدنية',1,'','[]','[]','',0,1,3,'2026-10-13 13:53:41'),(15,'كنافة',15.00,'حلويات','كنافة نابلسية بالجبنة',1,'','[]','[]','حليب، جلوتين',0,1,1,'2026-10-13 13:53:41'),(16,'بقلاوة',12.00,'حلويات','بقلاوة بالفستق الحلبي',1,'','[]','[]','مكسرات، جلوتين',0,1,2,'2026-10-13 13:53:41');
/*!40000 ALTER TABLE `menu` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `id` int NOT NULL AUTO_INCREMENT,
  `items` json NOT NULL,
  `total` decimal(10,2) NOT NULL,
  `status` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'جديد',
  `customer_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `customer_phone` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
  `customer_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `notes` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_status` (`status`),
  KEY `idx_created` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `orders`
--

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
INSERT INTO `orders` VALUES (1,'[{\"name\": \"بيتزا مارغريتا\", \"quantity\": 1, \"subtotal\": 30, \"unit_price\": 30, \"menu_item_id\": 4, \"selected_variant\": null, \"selected_modifiers\": []}]',40.00,'جديد','Manar','0567000000','البيرة - شارع السلام','ما بدي يكون عليها اضافات','2026-11-20 16:00:40','2026-11-20 16:06:19');
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `pages`
--

DROP TABLE IF EXISTS `pages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `subtitle` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `texteditor` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `thumbnail` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `background_image` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `publish_date` timestamp NULL DEFAULT NULL,
  `publish` tinyint(1) DEFAULT '0',
  `template_id` int DEFAULT NULL,
  `seo` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`),
  KEY `fk_pages_template` (`template_id`),
  CONSTRAINT `fk_pages_template` FOREIGN KEY (`template_id`) REFERENCES `templates` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pages`
--

LOCK TABLES `pages` WRITE;
/*!40000 ALTER TABLE `pages` DISABLE KEYS */;
INSERT INTO `pages` VALUES (3,'dfgfd',NULL,NULL,NULL,NULL,'/uhjukj',NULL,1,1,NULL,'2026-10-16 14:43:11','2026-10-16 14:45:34');
/*!40000 ALTER TABLE `pages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `key` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `value` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
INSERT INTO `settings` VALUES ('about','مطعم الشام يقدم أشهى الأطباق الشرقية والمشاوي الطازجة.'),('address','شارع الجامعة، رام الله، فلسطين'),('branches','فرع رئيسي - رام الله'),('currency','شيكل'),('deliveryAreas','رام الله، البيرة، بيتونيا'),('deliveryFee','10'),('deliveryTime','30-45 دقيقة'),('footerAbout','مرحبا بكم '),('footerCopyright',''),('footerLinks','من نحن | /'),('footerSocials',''),('headerAutoPages','0'),('headerCtaText',''),('headerCtaUrl',''),('headerLinks','من نحن | /\nالرئيسية | /'),('hours','يومياً من 10 صباحاً حتى 12 منتصف الليل'),('logo',''),('minOrder','30'),('paymentMethods','نقداً عند التسليم، بطاقة عند الاستلام'),('phone','0599-123-456'),('restaurantName','مطعم الشام'),('tagline','أصالة المطبخ الشامي في كل لقمة');
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `templates`
--

DROP TABLE IF EXISTS `templates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `templates` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('file','code') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `key` (`key`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `templates`
--

LOCK TABLES `templates` WRITE;
/*!40000 ALTER TABLE `templates` DISABLE KEYS */;
INSERT INTO `templates` VALUES (1,'الصفحة الرئيسية','home','file',NULL,'2026-10-16 13:56:41','2026-10-16 13:56:41');
/*!40000 ALTER TABLE `templates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `password` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `email` varchar(255) DEFAULT NULL,
  `google_id` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `phone` (`phone`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `google_id` (`google_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb3;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Manar','0567000000','$2b$12$tw1BhDAaqe2rzhyqsmWn9.D.fCkqB2lwjQCJi7eQJLJeqoOMZ.lNS','2026-10-29 14:24:08','2026-10-29 14:24:08',NULL,NULL),(2,'Manar Dweikat',NULL,NULL,'2026-10-31 13:35:18','2026-10-31 13:35:18','dweikatmanar@gmail.com','102910227589026370443'),(3,'تيماء','0567070911','$2b$12$XPuwHsgETIBfZnD9jzHxGuZZRZ8Ef/kCuqQC6rszK5ov2YJe8UZ/O','2026-10-31 14:28:23','2026-10-31 14:28:23',NULL,NULL),(5,'Manar Sami','0567070910','$2b$12$Y27ibRKqVZuBTZWH6KYpGumwikjIkZ88QBXcgl.tbgAHGd750BdTe','2026-11-28 18:53:58','2026-11-28 18:53:58','samimanar000@gmail.com',NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-19 21:40:18
