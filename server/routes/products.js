const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db'); // Certifique-se de que este caminho aponta para o seu arquivo db.js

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
router.get('/', (req, res) => {
  db.all('SELECT * FROM products ORDER BY name ASC', [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

// 2. ADICIONAR PRODUTO (POST /api/board/products)
router.post('/', upload.single('image'), (req, res) => {
  const { name, description, price, cascas } = req.body;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

  const query = `
    INSERT INTO products (name, description, price, cascas, image_url)
    VALUES (?, ?, ?, ?, ?)
  `;

  db.run(query, [name, description, Number(price), Number(cascas) || 1, imageUrl], function (err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({
      id: this.lastID,
      name,
      description,
      price: Number(price),
      cascas: Number(cascas),
      image_url: imageUrl
    });
  });
});

// 3. DELETAR PRODUTO (DELETE /api/board/products/:id)
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  db.get('SELECT image_url FROM products WHERE id = ?', [id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (row && row.image_url) {
      const imagePath = path.join(__dirname, '../public', row.image_url);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath); // Remove o arquivo da foto do seu computador/servidor
      }
    }

    db.run('DELETE FROM products WHERE id = ?', [id], function (err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ success: true });
    });
  });
});

module.exports = router;
