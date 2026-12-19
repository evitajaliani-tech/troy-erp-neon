CREATE TABLE IF NOT EXISTS erp.shopee_export_balance_conversions (
 channel_code text NOT NULL CHECK (channel_code IN ('SHOPEE_MY','SHOPEE_SG')),
 order_no text NOT NULL CHECK (order_no ~ '^(MY|SG)-[A-Z0-9]{10,30}$'),
 transaction_at timestamp NOT NULL,
 direction text NOT NULL CHECK (direction IN ('IN','OUT')),
 amount_idr numeric(20,0) NOT NULL,
 PRIMARY KEY (channel_code,order_no,transaction_at,direction),
 CHECK ((channel_code='SHOPEE_MY' AND left(order_no,3)='MY-') OR (channel_code='SHOPEE_SG' AND left(order_no,3)='SG-')),
 CHECK ((direction='IN' AND amount_idr>=0) OR (direction='OUT' AND amount_idr<=0))
);
