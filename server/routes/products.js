const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db');

// Configura o armazenamento local das fotos recebidas
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, '../public/uploads');
    
    // Garante que a pasta para salvar as imagens exista localmente
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

// Aceita estritamente apenas os formatos de imagem PNG e JPEG
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Formato inválido. Apenas PNG ou JPEG são permitidos!'), false);
  }
};

const upload = multer({ storage: storage, fileFilter: fileFilter });

// 1. LISTAR PRODUTOS (GET /api/board/products)
router.get('/', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM products ORDER BY name ASC');
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao listar produtos:', err);
    return res.status(500).json({ error: err.message });
  }
});

// 2. ADICIONAR PRODUTO (POST /api/board/products)
router.post('/', upload.single('image'), async (req, res) => {
  const { name, description, price, cascas } = req.body;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

  try {
    const insertQuery = `
      INSERT INTO products (name, description, price, cascas, image_url)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `;

    const result = await db.query(insertQuery, [
      name, 
      description, 
      Number(price), 
      Number(cascas) || 1, 
      imageUrl
    ]);

    return res.json({
      id: result.rows[0].id,
      name,
      description,
      price: Number(price),
      cascas: Number(cascas),
      image_url: imageUrl
    });
  } catch (err) {
    console.error('❌ Erro ao adicionar produto:', err);
    return res.status(500).json({ error: err.message });
  }
});

// 3. DELETAR PRODUTO (DELETE /api/board/products/:id)
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    // Busca a URL da imagem para exclusão física
    const checkResult = await db.query('SELECT image_url FROM products WHERE id = $1', [id]);
    const row = checkResult.rows[0];

    if (row && row.image_url) {
      const imagePath = path.join(__dirname, '../public', row.image_url);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    // Deleta o registro do banco
    await db.query('DELETE FROM products WHERE id = $1', [id]);
    
    return res.json({ success: true });
  } catch (err) {
    console.error('❌ Erro ao deletar produto:', err);
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
