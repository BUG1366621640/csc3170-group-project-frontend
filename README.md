# CSC3170 Warehouse Frontend

这是一个独立的前端工程，用来对接 `csc3170-group-project` 里的 Flask 后端 API。

## 运行方式

1. 先启动后端仓库里的服务，默认地址是 `http://127.0.0.1:5000`。
2. 进入这个前端目录后运行：

```sh
python app.py
```

3. 打开浏览器访问：

```text
http://127.0.0.1:8000
```

## 配置

如果后端不是默认地址，可以先设置环境变量：

```sh
set BACKEND_URL=http://127.0.0.1:5000
```

然后再启动 `app.py`。

## 功能

- 资源总览和统计卡片
- 供应商、产品、货位、机器人、库存、订单浏览
- 创建常用资源
- 库存设置、移动、入库、出库
- LLM 自然语言生成只读 SQL
- 通过本地代理访问后端 `/api`

## 后端联动

当前前端已适配后端新增的 `POST /api/llm/query` 接口。该功能会返回 `valid_request`、`sql_query` 和 `fields` 三个字段，可直接在页面中的 LLM 面板预览结果。