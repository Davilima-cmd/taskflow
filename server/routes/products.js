const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

// Protege todas as rotas de produtos
router.use(requireAuth);

// Helper para obter o Tenant (company_id)
const getCompanyId = (req) => req.user?.company_id || null;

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

// 1. LISTAR PRODUTOS (GET /api/products)
router.get('/', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    let queryText = 'SELECT * FROM products WHERE deleted_at IS NULL';
    const params = [];

    if (companyId) {
      params.push(companyId);
      queryText += ' AND company_id = $1';
    }

    queryText += ' ORDER BY name ASC';

    const result = await db.query(queryText, params);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao listar produtos:', err);
    return res.status(500).json({ error: 'Erro ao buscar produtos.' });
  }
});

// 2. ADICIONAR PRODUTO (POST /api/products)
router.post('/', upload.single('image'), async (req, res) => {
  const { name, description, price, cascas } = req.body;
  const companyId = getCompanyId(req);
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

  if (!name || price === undefined) {
    return res.status(400).json({ error: 'Nome e Preço são obrigatórios.' });
  }

  try {
    const insertQuery = `
      INSERT INTO products (name, description, price, cascas, image_url, company_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;

    const result = await db.query(insertQuery, [
      name.trim(), 
      description || '', 
      Number(price) || 0, 
      Number(cascas) || 1, 
      imageUrl,
      companyId
    ]);

    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao adicionar produto:', err);
    return res.status(500).json({ error: 'Erro ao criar produto.' });
  }
});

// 3. EDITAR / ATUALIZAR PRODUTO (PUT /api/products/:id)
router.put('/:id', upload.single('image'), async (req, res) => {
  const { id } = req.params;
  const { name, description, price, cascas } = req.body;
  const companyId = getCompanyId(req);

  try {
    // Busca o produto existente
    let checkQuery = 'SELECT * FROM products WHERE id = $1 AND deleted_at IS NULL';
    const checkParams = [id];

    if (companyId) {
      checkQuery += ' AND company_id = $2';
      checkParams.push(companyId);
    }

    const prodCheck = await db.query(checkQuery, checkParams);
    if (prodCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }
    const currentProd = prodCheck.rows[0];

    let newImageUrl = currentProd.image_url;

    // Se uma nova imagem foi enviada, remove a antiga da pasta local e atualiza
    if (req.file) {
      if (currentProd.image_url) {
        const oldImagePath = path.join(__dirname, '../public', currentProd.image_url);
        if (fs.existsSync(oldImagePath)) {
          try {
            fs.unlinkSync(oldImagePath);
          } catch (unlinkErr) {
            console.warn('⚠️ Erro ao deletar imagem antiga:', unlinkErr.message);
          }
        }
      }
      newImageUrl = `/uploads/${req.file.filename}`;
    }

    const updateQuery = `
      UPDATE products SET
        name = $1,
        description = $2,
        price = $3,
        cascas = $4,
        image_url = $5,
        updated_at = NOW()
      WHERE id = $6 ${companyId ? 'AND company_id = $7' : ''}
      RETURNING *
    `;

    const updateParams = [
      name !== undefined ? name.trim() : currentProd.name,
      description !== undefined ? description : currentProd.description,
      price !== undefined ? Number(price) : currentProd.price,
      cascas !== undefined ? Number(cascas) : currentProd.cascas,
      newImageUrl,
      id
    ];

    if (companyId) updateParams.push(companyId);

    const result = await db.query(updateQuery, updateParams);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao atualizar produto:', err);
    return res.status(500).json({ error: 'Erro ao atualizar produto.' });
  }
});

// 4. DELETAR PRODUTO (Soft Delete) (DELETE /api/products/:id)
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    let deleteQuery = 'UPDATE products SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1';
    const params = [id];

    if (companyId) {
      deleteQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    deleteQuery += ' RETURNING id';

    const result = await db.query(deleteQuery, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }

    return res.json({ ok: true, message: 'Produto removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro ao deletar produto:', err);
    return res.status(500).json({ error: 'Erro ao excluir produto.' });
  }
});

module.exports = router;
