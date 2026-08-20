# TTD Live Smart Queue - Machine Learning Model Specifications

This document describes the wait-time machine learning prediction engine.

---

## 1. Feature Representation

The ML model predicts the actual waiting time of devotees inside a virtual queue compartment based on the following input vector features:

| Feature Column | Data Type | Description |
| -------------- | --------- | ----------- |
| `queue_id` | Integer | ID mapping of the assigned queue A/B/C |
| `hour_of_day` | Integer | Hour of arrival (0 to 23) |
| `day_of_week` | Integer | Day index (0: Monday to 6: Sunday) |
| `is_weekend` | Binary | 1 if weekend, 0 otherwise |
| `is_festival` | Binary | 1 if major TTD festival / holiday, 0 otherwise |
| `queue_count` | Integer | Number of devotees currently in the queue |
| `maximum_capacity`| Integer | Queue capacity limit |
| `capacity_pct` | Float | Ratio of queue count to max capacity (0 to 100) |
| `processing_rate` | Float | Configured throughput rate per minute |
| `rolling_rate` | Float | Actual rolling average of processing speed |
| `active_gates` | Integer | Number of active scanning gates (1 to 3) |
| `recent_delay` | Float | Current reported operational delay in minutes |
| `tokens_generated_recent`| Integer | Rate of incoming devotees registering |

---

## 2. Model Training & Evaluation

The system automatically trains and evaluates three models:

1. **Linear Regression**: Establishes a baseline. Fast, but misses non-linear queue interactions.
2. **Random Forest Regressor**: Handles feature interaction and is highly resilient to outliers.
3. **Gradient Boosting Regressor**: Captures sequential errors and yields high prediction accuracy.

### Evaluation Metrics
We use standard regression metrics to compare models:
- **Mean Absolute Error (MAE)**: Measures average prediction error.
- **Root Mean Squared Error (RMSE)**: Penalizes larger error variances.
- **Coefficient of Determination ($R^2$ Score)**: Measures variance explanation.

The model scoring highest on the $R^2$ validation test is saved locally to `backend/app/data/best_ml_model.pkl` and loaded on subsequent predictions.

---

## 3. Fallback and Safeguards

To prevent system crashes in edge conditions, the model relies on these safeguards:
1. **Low Confidence Fallback**: If predictions yield values below standard bounds (e.g. less than 5 minutes or negative values), the formula-based estimator overrides it.
2. **Feature Validity check**: If input features contain division by zero or NaN values, it falls back immediately.
3. **Auto-Training**: If the pickle file is missing on startup, the system generates synthetic crowd data, trains models, evaluates metrics, and writes the pickle file on-the-fly, ensuring it is instantly ready.
