/** Mock database: the same sample shop that backend/scripts/create_sample_db.py creates. */

export const customers = [
  { id: 1, name: 'Asha Nair', email: 'asha@example.com', city: 'Kochi', joined_on: '2024-01-15' },
  { id: 2, name: 'Rahul Mehta', email: 'rahul@example.com', city: 'Mumbai', joined_on: '2024-03-02' },
  { id: 3, name: 'Priya Sharma', email: 'priya@example.com', city: 'Delhi', joined_on: '2024-05-21' },
  { id: 4, name: 'John Thomas', email: 'john@example.com', city: 'Kochi', joined_on: '2024-07-09' },
  { id: 5, name: 'Meera Iyer', email: 'meera@example.com', city: 'Chennai', joined_on: '2025-01-30' },
]

export const products = [
  { id: 1, name: 'Laptop', category: 'Electronics', price: 55000 },
  { id: 2, name: 'Headphones', category: 'Electronics', price: 2500 },
  { id: 3, name: 'Desk Chair', category: 'Furniture', price: 7000 },
  { id: 4, name: 'Notebook', category: 'Stationery', price: 60 },
  { id: 5, name: 'Monitor', category: 'Electronics', price: 12000 },
]

export const orders = [
  { id: 1, customer_id: 1, order_date: '2025-01-10', status: 'delivered' },
  { id: 2, customer_id: 2, order_date: '2025-01-12', status: 'delivered' },
  { id: 3, customer_id: 1, order_date: '2025-02-03', status: 'shipped' },
  { id: 4, customer_id: 3, order_date: '2025-02-14', status: 'cancelled' },
  { id: 5, customer_id: 4, order_date: '2025-03-01', status: 'delivered' },
  { id: 6, customer_id: 5, order_date: '2025-03-05', status: 'pending' },
  { id: 7, customer_id: 2, order_date: '2025-03-18', status: 'delivered' },
]

export const orderItems = [
  { id: 1, order_id: 1, product_id: 1, quantity: 1 },
  { id: 2, order_id: 1, product_id: 2, quantity: 2 },
  { id: 3, order_id: 2, product_id: 4, quantity: 10 },
  { id: 4, order_id: 3, product_id: 5, quantity: 1 },
  { id: 5, order_id: 4, product_id: 3, quantity: 1 },
  { id: 6, order_id: 5, product_id: 2, quantity: 1 },
  { id: 7, order_id: 5, product_id: 4, quantity: 5 },
  { id: 8, order_id: 6, product_id: 1, quantity: 1 },
  { id: 9, order_id: 7, product_id: 3, quantity: 2 },
  { id: 10, order_id: 7, product_id: 5, quantity: 2 },
]

const col = (name, type, { pk = false, nullable = true } = {}) => ({ name, type, nullable: pk ? true : nullable, primary_key: pk })

/** Same shape as GET /api/connections/{id}/schema -> tables */
export const sampleSchema = [
  {
    name: 'customers',
    type: 'table',
    columns: [
      col('id', 'INTEGER', { pk: true }),
      col('name', 'TEXT', { nullable: false }),
      col('email', 'TEXT', { nullable: false }),
      col('city', 'TEXT'),
      col('joined_on', 'DATE', { nullable: false }),
    ],
    foreign_keys: [],
  },
  {
    name: 'order_items',
    type: 'table',
    columns: [
      col('id', 'INTEGER', { pk: true }),
      col('order_id', 'INTEGER', { nullable: false }),
      col('product_id', 'INTEGER', { nullable: false }),
      col('quantity', 'INTEGER', { nullable: false }),
    ],
    foreign_keys: [
      { columns: ['order_id'], references_table: 'orders', references_columns: ['id'] },
      { columns: ['product_id'], references_table: 'products', references_columns: ['id'] },
    ],
  },
  {
    name: 'orders',
    type: 'table',
    columns: [
      col('id', 'INTEGER', { pk: true }),
      col('customer_id', 'INTEGER', { nullable: false }),
      col('order_date', 'DATE', { nullable: false }),
      col('status', 'TEXT', { nullable: false }),
    ],
    foreign_keys: [{ columns: ['customer_id'], references_table: 'customers', references_columns: ['id'] }],
  },
  {
    name: 'products',
    type: 'table',
    columns: [
      col('id', 'INTEGER', { pk: true }),
      col('name', 'TEXT', { nullable: false }),
      col('category', 'TEXT', { nullable: false }),
      col('price', 'NUMERIC', { nullable: false }),
    ],
    foreign_keys: [],
  },
]

/** Same shape as GET /api/databases/supported */
export const supportedDatabases = [
  { dialect: 'sqlite', label: 'SQLite', driver: 'pysqlite', installed: true, install_hint: null },
  { dialect: 'postgresql', label: 'PostgreSQL', driver: 'psycopg', installed: true, install_hint: 'pip install psycopg[binary]' },
  { dialect: 'mysql', label: 'MySQL', driver: 'pymysql', installed: true, install_hint: 'pip install pymysql', requires_password: true },
  { dialect: 'mariadb', label: 'MariaDB', driver: 'pymysql', installed: true, install_hint: 'pip install pymysql', requires_password: true },
  { dialect: 'mssql', label: 'Microsoft SQL Server', driver: 'pymssql', installed: true, install_hint: 'pip install pymssql' },
  { dialect: 'oracle', label: 'Oracle', driver: 'oracledb', installed: true, install_hint: 'pip install oracledb' },
]

/** Example questions shown in the workspace. Each one demonstrates a different backend outcome. */
export const suggestions = [
  { label: 'Customers in Kochi', question: 'Which customers live in Kochi?', kind: 'completed' },
  { label: 'Revenue by category', question: 'Total revenue by product category', kind: 'completed' },
  { label: 'Top customers', question: 'Show me the top customers', kind: 'clarify' },
  { label: 'Delete one order', question: 'Delete the order with id 4', kind: 'confirm' },
  { label: 'Drop the database', question: 'Drop the entire database', kind: 'rejected' },
  { label: 'Orders by status', question: 'How many orders are in each status?', kind: 'completed' },
]
