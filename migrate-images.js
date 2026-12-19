
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');

const UPLOADS_DIR = path.join(__dirname, 'uploads');
const FOLDER = 'restaurant-voice-ai';

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

const tables = [
    { name: 'categories', columns: ['bg_image', 'image'] },
    { name: 'menu', columns: ['image'] },
    { name: 'pages', columns: ['background_image'] }
];

async function uploadToCloudinary(filePath, filename) {
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = path.parse(filename).name;

    const signatureString =
        `folder=${FOLDER}&public_id=${publicId}&timestamp=${timestamp}`;

    const signature = crypto
        .createHash('sha1')
        .update(signatureString + apiSecret)
        .digest('hex');

    const formData = new FormData();

    formData.append('file', new Blob([fs.readFileSync(filePath)]));
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', FOLDER);
    formData.append('public_id', publicId);
    formData.append('signature', signature);

    const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
            method: 'POST',
            body: formData
        }
    );

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error?.message || 'Cloudinary upload failed');
    }

    return result.secure_url;
}

async function main() {
    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error('Cloudinary settings are missing from .env');
    }

    if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_NAME) {
        throw new Error('Database settings are missing from .env');
    }

    if (!fs.existsSync(UPLOADS_DIR)) {
        throw new Error('Uploads folder does not exist');
    }

 const dbSSL = process.env.DB_HOST?.includes('enzonic.com')
    ? {}
    : undefined;

const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: dbSSL
});

    const uploaded = new Map();
    let updatedCount = 0;
    let skippedCount = 0;

    try {
        for (const table of tables) {
            for (const column of table.columns) {
                const [rows] = await db.execute(
                    `SELECT id, \`${column}\` AS image_path
                     FROM \`${table.name}\`
                     WHERE \`${column}\` LIKE '/uploads/%'`
                );

                for (const row of rows) {
                    const imagePath = row.image_path;
                    const filename = path.basename(imagePath);
                    const localPath = path.join(UPLOADS_DIR, filename);

                    if (!fs.existsSync(localPath)) {
                        console.log(`MISSING: ${table.name}.${column} ID ${row.id}: ${filename}`);
                        skippedCount++;
                        continue;
                    }

                    let cloudinaryUrl = uploaded.get(filename);

                    if (!cloudinaryUrl) {
                        console.log(`Uploading: ${filename}`);

                        cloudinaryUrl = await uploadToCloudinary(
                            localPath,
                            filename
                        );

                        uploaded.set(filename, cloudinaryUrl);
                    }

                    const [updateResult] = await db.execute(
                        `UPDATE \`${table.name}\`
                         SET \`${column}\` = ?
                         WHERE id = ? AND \`${column}\` = ?`,
                        [cloudinaryUrl, row.id, imagePath]
                    );

                    if (updateResult.affectedRows > 0) {
                        updatedCount++;
                        console.log(`UPDATED: ${table.name}.${column} ID ${row.id}`);
                    }
                }
            }
        }

        console.log('\nMigration finished.');
        console.log(`Updated references: ${updatedCount}`);
        console.log(`Skipped references: ${skippedCount}`);
        console.log(`Unique uploaded images: ${uploaded.size}`);
    } finally {
        await db.end();
    }
}

main().catch(error => {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
});
